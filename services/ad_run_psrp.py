#!/usr/bin/env python3
"""Выполняет PowerShell на контроллере домена через WinRM/NTLM.

Скрипт приходит в stdin, результат и ошибки возвращаются в stdout/stderr.
Пароль читается только из AD_PASSWORD и никуда не выводится.
"""

import os
import sys

from pypsrp.client import Client


def env_value(name: str, default: str | None = None) -> str:
    value = os.environ.get(name, default)
    if value is None or value == "":
        raise RuntimeError(f"Не задана переменная {name}")
    return value.rstrip("\r")


def main() -> int:
    script = sys.stdin.read()
    if not script.strip():
        raise RuntimeError("Пустой PowerShell-скрипт")

    client = Client(
        server=env_value("AD_HOST"),
        port=int(env_value("AD_WINRM_PORT", "5985")),
        username=env_value("AD_USER"),
        password=env_value("AD_PASSWORD"),
        auth="ntlm",
        ssl=False,
        encryption="auto",
        connection_timeout=10,
        read_timeout=30,
    )
    output, streams, had_errors = client.execute_ps(script)
    if output:
        sys.stdout.write(str(output))
        if not str(output).endswith("\n"):
            sys.stdout.write("\n")

    if had_errors:
        for error in streams.error:
            sys.stderr.write(f"{error}\n")
        return 1
    return 0


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
        raise SystemExit(main())
    except Exception as error:
        sys.stderr.write(f"{type(error).__name__}: {error}\n")
        raise SystemExit(1)
