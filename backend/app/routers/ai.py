"""/api/ai routes — owned by the ai agent (stub: no endpoints yet besides status)."""

from fastapi import APIRouter

router = APIRouter()


@router.get("/status")
def status() -> dict[str, str]:
    """Reports that the ai module is mounted. Real endpoints are added by the ai agent."""
    return {"module": "ai", "state": "not_implemented"}
