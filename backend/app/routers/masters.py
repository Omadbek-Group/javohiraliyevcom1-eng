"""/api/masters routes — owned by the projects agent (stub: no endpoints yet besides status)."""

from fastapi import APIRouter

router = APIRouter()


@router.get("/status")
def status() -> dict[str, str]:
    """Reports that the masters module is mounted. Real endpoints are added by the projects agent."""
    return {"module": "masters", "state": "not_implemented"}
