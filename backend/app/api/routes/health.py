from fastapi import APIRouter

router = APIRouter()


@router.get("/health")
async def health_check():
    return {"status": "healthy", "service": "api"}


@router.get("/ready")
async def readiness_check():
    # Add DB/Redis checks here as needed
    return {"status": "ready"}
