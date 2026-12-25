from fastapi import APIRouter

from app.api.v1 import (
    audit_logs,
    auth,
    cycles,
    dashboard,
    draws,
    groups,
    notifications,
    payments,
    payouts,
    reports,
    slots,
    templates,
)

api_router = APIRouter()

api_router.include_router(auth.router)
api_router.include_router(dashboard.router)
api_router.include_router(groups.router)
api_router.include_router(slots.router)
api_router.include_router(cycles.router)
api_router.include_router(payments.router)
api_router.include_router(draws.router)
api_router.include_router(payouts.router)
api_router.include_router(notifications.router)
api_router.include_router(templates.router)
api_router.include_router(reports.router)
api_router.include_router(audit_logs.router)
