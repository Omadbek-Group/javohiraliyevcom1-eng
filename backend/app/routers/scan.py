"""/api/scan routes — owned by the scan agent (stub: no endpoints yet besides status)."""

from fastapi import APIRouter

router = APIRouter()


@router.get("/status")
def status() -> dict[str, str]:
    """Reports that the scan module is mounted. Real endpoints are added by the scan agent."""
    return {"module": "scan", "state": "not_implemented"}
