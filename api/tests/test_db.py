"""How the engine reaches a hosted Postgres: driver, pooling and verified TLS. Nothing here opens a connection."""

import hashlib
import ssl
import tomllib
from pathlib import Path

import pytest
from sqlalchemy import event
from sqlalchemy.pool import NullPool

from app.db import make_engine

API_DIR = Path(__file__).resolve().parent.parent
REMOTE = "postgresql://user:pw@db.example.com:6543/postgres"
# SHA-256 of Supabase's published roots, as in github.com/supabase/cli (supabase-ca-templates).
SUPABASE_ROOTS = {
    "807025ad50d4ed219d2c9c7d299c004f824eb00cf7f65afef607d07b72e6cafa",  # 2021, valid to 2031
    "5f9b77951a7aa1303f9b58eea9bfa89e358cfdc15f9786ff10d4930a722c9ae2",  # 2025, valid to 2035
}


class _Stop(Exception):
    pass


def connect_params(url: str) -> dict:
    """What the driver's connect() would be called with, stopping just before it."""
    engine = make_engine(url)
    seen = {}

    @event.listens_for(engine, "do_connect")
    def capture(dialect, record, cargs, cparams):
        seen.update(cparams)
        raise _Stop

    with pytest.raises(_Stop):
        engine.connect()
    return seen


def test_postgres_driver_is_a_runtime_dependency():
    project = tomllib.loads((API_DIR / "pyproject.toml").read_text())["project"]
    assert any(dep.startswith("pg8000") for dep in project["dependencies"])


@pytest.mark.parametrize("scheme", ["postgresql", "postgres", "postgresql+pg8000"])
def test_postgres_urls_use_pg8000_and_no_pool(scheme):
    engine = make_engine(f"{scheme}://user:p%40w@db.example.com:6543/postgres")
    assert engine.url.drivername == "postgresql+pg8000"
    assert engine.url.password == "p@w"
    assert isinstance(engine.pool, NullPool)


@pytest.mark.parametrize("query", ["", "?sslmode=require", "?sslmode=disable", "?pgbouncer=true&sslmode=prefer"])
def test_remote_postgres_always_verifies_tls(query):
    params = connect_params(REMOTE + query)
    context = params["ssl_context"]
    assert context.verify_mode == ssl.CERT_REQUIRED
    assert context.check_hostname is True
    assert not {"sslmode", "pgbouncer"} & set(params)  # pg8000 rejects keywords it doesn't know
    assert (params["host"], params["port"]) == ("db.example.com", 6543)


def test_remote_postgres_trusts_supabase_roots():
    certs = connect_params(REMOTE)["ssl_context"].get_ca_certs(binary_form=True)
    assert SUPABASE_ROOTS <= {hashlib.sha256(cert).hexdigest() for cert in certs}


@pytest.mark.parametrize("host", ["localhost", "127.0.0.1"])
def test_local_postgres_needs_no_tls(host):
    assert connect_params(f"postgresql://user:pw@{host}:5432/postgres?sslmode=disable")["ssl_context"] is False


def test_a_host_in_the_query_does_not_dodge_tls():
    params = connect_params("postgresql://user:pw@localhost/postgres?host=db.example.com")
    assert params["host"] == "db.example.com"
    assert params["ssl_context"].verify_mode == ssl.CERT_REQUIRED
