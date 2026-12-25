from fastapi import APIRouter, Depends, HTTPException, status
from app.core.auth import CurrentUser, get_current_user
from app.core.supabase import get_supabase_admin
from app.schemas.models import ProfileUpdate

router = APIRouter(prefix="/profile", tags=["Profile"])


@router.get("")
async def get_profile(user: CurrentUser = Depends(get_current_user)):
    supabase = get_supabase_admin()
    resp = supabase.table("profiles").select("*").eq("id", user.id).limit(1).execute()
    if not resp.data:
        created = (
            supabase.table("profiles")
            .insert({"id": user.id, "email": user.email, "full_name": (user.email or "Reader").split("@")[0]})
            .execute()
        )
        return created.data[0]
    return resp.data[0]


@router.patch("")
async def update_profile(payload: ProfileUpdate, user: CurrentUser = Depends(get_current_user)):
    updates = payload.model_dump(exclude_none=True)
    if not updates:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No fields provided to update.")

    supabase = get_supabase_admin()
    resp = supabase.table("profiles").update(updates).eq("id", user.id).execute()
    if not resp.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found.")
    return resp.data[0]
