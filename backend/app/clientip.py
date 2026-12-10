"""The real client address for per-user limits.

Behind a reverse proxy (Hugging Face Space, nginx) the TCP peer is the proxy, so every user would
share one rate-limit bucket. Each trusted proxy appends the address it saw to X-Forwarded-For, so
with USTA_PROXY_HOPS = n the client is the n-th entry from the right. Entries further left were
written by the client itself and are never trusted (no spoofing past the limit).
"""

from starlette.requests import Request

from .config import get_settings


def client_ip(request: Request) -> str:
    peer = request.client.host if request.client else "unknown"
    hops = get_settings().usta_proxy_hops
    if hops <= 0:
        return peer
    chain = [p.strip() for p in request.headers.get("x-forwarded-for", "").split(",") if p.strip()]
    return chain[-hops] if len(chain) >= hops else peer
