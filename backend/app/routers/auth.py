"""/api/auth routes — owned by the projects agent (stub: no endpoints yet besides status)."""

from fastapi import APIRouter

router = APIRouter()


@router.get("/status")
def status() -> dict[str, str]:
    """Reports that the auth module is mounted. Real endpoints are added by the projects agent."""
    return {"module": "auth", "state": "not_implemented"}
