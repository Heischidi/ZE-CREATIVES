"""
Public endpoints — no authentication required.
Jobs, creative profiles, categories browsing.
"""
import time
from typing import Optional
from uuid import UUID
import qrcode
from fastapi import APIRouter, Query, HTTPException, status as http_status
from fastapi.responses import Response
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload, joinedload

from app.core.config import settings
from app.core.deps import DBSession
from app.core.enums import JobStatus, AccountStatus, UserRole
from app.core.identity import validate_username, normalize_username, is_username_available
from app.models import (
    Job, CreativeProfile, CreativeProfileCategory, CreativeProfileSkill,
    User, CreativeCategory, Skill, SubscriptionPlan, Announcement,
    PortfolioProject,
)

router = APIRouter()

# Lightweight in-memory TTL cache for high-traffic public reads
_PUBLIC_CACHE: dict[str, tuple[float, object]] = {}


def _cache_get(key: str):
    entry = _PUBLIC_CACHE.get(key)
    if not entry:
        return None
    expires_at, value = entry
    if time.monotonic() > expires_at:
        _PUBLIC_CACHE.pop(key, None)
        return None
    return value


def _cache_set(key: str, value: object, ttl_seconds: int) -> None:
    _PUBLIC_CACHE[key] = (time.monotonic() + ttl_seconds, value)


def _public_site_url() -> str:
    url = settings.frontend_url
    if not url or "localhost" in url or "127.0.0.1" in url:
        return "https://ze-creatives.vercel.app"
    return url


def _build_qr_svg(data: str) -> str:
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_H,
        box_size=10,
        border=3,
    )
    qr.add_data(data)
    qr.make(fit=True)
    matrix = qr.get_matrix()
    size = len(matrix)
    box = 10
    dim = size * box
    rects = []
    for r_idx, row in enumerate(matrix):
        for c_idx, cell in enumerate(row):
            if cell:
                rects.append(
                    f'<rect x="{c_idx * box}" y="{r_idx * box}" width="{box}" height="{box}" fill="#2E2838"/>'
                )
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {dim} {dim}" width="{dim}" height="{dim}" shape-rendering="crispEdges">'
        f'<rect width="{dim}" height="{dim}" fill="#FFFFFF"/>'
        f'{"".join(rects)}'
        f'</svg>'
    )


async def _resolve_creative_for_verify(db: DBSession, identifier: str) -> Optional[CreativeProfile]:
    clean = identifier.strip()
    if not clean:
        return None

    base_q = (
        select(CreativeProfile)
        .join(User, User.id == CreativeProfile.user_id)
        .where(User.role == UserRole.CREATIVE, User.deleted_at.is_(None))
        .options(
            joinedload(CreativeProfile.user),
            selectinload(CreativeProfile.categories).selectinload(CreativeProfileCategory.category),
            selectinload(CreativeProfile.skills).selectinload(CreativeProfileSkill.skill),
        )
    )

    is_uuid = False
    try:
        UUID(clean)
        is_uuid = True
    except ValueError:
        is_uuid = False

    if is_uuid:
        query = base_q.where((CreativeProfile.id == clean) | (User.id == clean))
    else:
        handle = clean.lstrip("@").lower()
        query = base_q.where(
            (func.upper(User.member_id) == clean.upper()) | (User.username == handle)
        )

    res = await db.execute(query)
    return res.unique().scalar_one_or_none()


@router.get("/verify/{identifier}")
async def verify_creative_identity(identifier: str, db: DBSession):
    """Live public verification endpoint invoked when anyone scans a Creative's QR code."""
    profile = await _resolve_creative_for_verify(db, identifier)
    if not profile or not profile.user:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail="No Ze: Creatives member matches this verification code.",
        )

    user = profile.user
    is_verified = user.status == AccountStatus.ACTIVE
    member_ref = user.member_id or str(profile.id)
    verify_url = f"{_public_site_url()}/verify/{member_ref}"
    qr_path = f"/api/v1/public/creatives/{member_ref}/qr.svg"

    return {
        "verified": is_verified,
        "status": user.status.value,
        "badge_label": "Official Verified Zë Creative" if is_verified else f"Status: {user.status.value.replace('_', ' ').title()}",
        "member_id": user.member_id,
        "username": user.username,
        "profile_id": str(profile.id),
        "first_name": user.first_name,
        "last_name": user.last_name,
        "full_name": f"{user.first_name} {user.last_name}".strip(),
        "avatar_url": user.avatar_url,
        "headline": profile.professional_headline,
        "bio": profile.bio,
        "location": profile.location,
        "availability": profile.availability.value if profile.availability else "available",
        "portfolio_url": profile.website_url,
        "is_public": profile.is_public,
        "member_since": user.created_at.isoformat() if user.created_at else None,
        "verification_url": verify_url,
        "qr_svg_url": qr_path,
        "categories": [
            c.category.name for c in (profile.categories or []) if getattr(c, "category", None)
        ],
        "skills": [
            (s.skill.name if getattr(s, "skill", None) else s.custom_skill)
            for s in (profile.skills or [])
            if (getattr(s, "skill", None) or s.custom_skill)
        ],
    }


@router.get("/creatives/{identifier}/qr.svg")
async def get_creative_qr_svg(identifier: str, db: DBSession):
    """Auto-generate a permanent high-contrast QR SVG encoding the Creative's live verification URL."""
    profile = await _resolve_creative_for_verify(db, identifier)
    if not profile or not profile.user:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail="Creative not found for QR generation.",
        )
    member_ref = profile.user.member_id or str(profile.id)
    verify_url = f"{_public_site_url()}/verify/{member_ref}"
    svg_xml = _build_qr_svg(verify_url)
    return Response(
        content=svg_xml,
        media_type="image/svg+xml",
        headers={"Cache-Control": "public, max-age=86400"},
    )


@router.get("/check-username")
async def check_username(username: str = Query(..., min_length=1), db: DBSession = None):
    """Real-time availability check for user-chosen @username handles."""
    normalized = normalize_username(username)
    try:
        clean = validate_username(normalized)
    except ValueError as exc:
        return {
            "username": normalized,
            "valid": False,
            "available": False,
            "reason": str(exc),
        }

    available = await is_username_available(db, clean)
    return {
        "username": clean,
        "valid": True,
        "available": available,
        "reason": None if available else f"@{clean} is already taken. Try another username.",
    }


@router.get("/home")
async def get_public_home(db: DBSession, response: Response):
    """Batched homepage payload (jobs + creatives + live counts) in a single round-trip."""
    response.headers["Cache-Control"] = "public, max-age=30, stale-while-revalidate=120"
    cached = _cache_get("public_home")
    if cached is not None:
        return cached

    # Active jobs count + top 5 featured/recent jobs
    jobs_total = (
        await db.scalar(
            select(func.count(Job.id)).where(
                Job.status == JobStatus.ACTIVE, Job.deleted_at.is_(None)
            )
        )
        or 0
    )
    jobs_res = await db.execute(
        select(Job)
        .where(Job.status == JobStatus.ACTIVE, Job.deleted_at.is_(None))
        .options(joinedload(Job.client), joinedload(Job.category))
        .order_by(Job.is_featured.desc(), Job.published_at.desc())
        .limit(5)
    )
    jobs = jobs_res.unique().scalars().all()

    # Public active creatives count + top 6 creatives (skip unused work_experiences)
    creatives_total = (
        await db.scalar(
            select(func.count(CreativeProfile.id))
            .join(User, User.id == CreativeProfile.user_id)
            .where(
                User.status == AccountStatus.ACTIVE,
                User.role == UserRole.CREATIVE,
                User.deleted_at.is_(None),
                CreativeProfile.is_public == True,
            )
        )
        or 0
    )
    creatives_res = await db.execute(
        select(CreativeProfile)
        .join(User, User.id == CreativeProfile.user_id)
        .where(
            User.status == AccountStatus.ACTIVE,
            User.role == UserRole.CREATIVE,
            User.deleted_at.is_(None),
            CreativeProfile.is_public == True,
        )
        .options(
            joinedload(CreativeProfile.user),
            selectinload(CreativeProfile.categories).selectinload(CreativeProfileCategory.category),
            selectinload(CreativeProfile.skills).selectinload(CreativeProfileSkill.skill),
            selectinload(CreativeProfile.portfolio_projects),
        )
        .order_by(CreativeProfile.profile_views.desc())
        .limit(6)
    )
    profiles = creatives_res.unique().scalars().all()

    # Active categories count
    categories_count = (
        await db.scalar(
            select(func.count(CreativeCategory.id)).where(CreativeCategory.is_active == True)
        )
        or 0
    )

    payload = {
        "jobs": [_format_job(j) for j in jobs],
        "jobs_total": int(jobs_total),
        "creatives": [
            _format_creative(p, detailed=True, include_work_experiences=False)
            for p in profiles
        ],
        "creatives_total": int(creatives_total),
        "categories_count": int(categories_count),
    }
    _cache_set("public_home", payload, ttl_seconds=30)
    return payload


@router.get("/jobs")
async def list_public_jobs(
    db: DBSession,
    response: Response,
    search: Optional[str] = None,
    category_id: Optional[str] = None,
    work_arrangement: Optional[str] = None,
    employment_type: Optional[str] = None,
    experience_level: Optional[str] = None,
    country: Optional[str] = None,
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
):
    response.headers["Cache-Control"] = "public, max-age=30, stale-while-revalidate=120"
    from sqlalchemy.orm import selectinload, joinedload
    query = (
        select(Job)
        .where(Job.status == JobStatus.ACTIVE, Job.deleted_at.is_(None))
        .options(joinedload(Job.client), joinedload(Job.category))
    )

    if search:
        query = query.where(Job.title.ilike(f"%{search}%"))
    if category_id:
        query = query.where(Job.category_id == category_id)
    if work_arrangement:
        query = query.where(Job.work_arrangement == work_arrangement)
    if employment_type:
        query = query.where(Job.employment_type == employment_type)
    if experience_level:
        query = query.where(Job.experience_level == experience_level)
    if country:
        query = query.where(Job.country.ilike(f"%{country}%"))

    total_result = await db.execute(
        select(func.count()).select_from(
            select(Job.id).where(Job.status == JobStatus.ACTIVE, Job.deleted_at.is_(None)).subquery()
        )
    )
    total = total_result.scalar()

    result = await db.execute(
        query.order_by(Job.is_featured.desc(), Job.published_at.desc())
        .offset((page - 1) * per_page)
        .limit(per_page)
    )
    jobs = result.unique().scalars().all()

    return {
        "total": total,
        "page": page,
        "per_page": per_page,
        "items": [_format_job(j) for j in jobs],
    }


@router.get("/jobs/{job_id}")
async def get_public_job(job_id: str, db: DBSession):
    from sqlalchemy.orm import joinedload
    result = await db.execute(
        select(Job)
        .where(Job.id == job_id, Job.status == JobStatus.ACTIVE)
        .options(joinedload(Job.client), joinedload(Job.category), joinedload(Job.skills))
    )
    job = result.unique().scalar_one_or_none()
    if not job:
        from fastapi import HTTPException, status
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found.")

    # Increment view count
    job.views_count = (job.views_count or 0) + 1

    return _format_job(job, detailed=True)


@router.get("/creatives")
async def list_public_creatives(
    db: DBSession,
    response: Response,
    category_id: Optional[str] = None,
    availability: Optional[str] = None,
    search: Optional[str] = None,
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
):
    response.headers["Cache-Control"] = "public, max-age=30, stale-while-revalidate=120"
    from sqlalchemy.orm import selectinload, joinedload
    # Only show profiles of ACTIVE users
    query = (
        select(CreativeProfile)
        .join(User, User.id == CreativeProfile.user_id)
        .where(
            User.status == AccountStatus.ACTIVE,
            User.role == UserRole.CREATIVE,
            CreativeProfile.is_public == True,
        )
        .options(
            joinedload(CreativeProfile.user),
            selectinload(CreativeProfile.categories).selectinload(CreativeProfileCategory.category),
            selectinload(CreativeProfile.skills).selectinload(CreativeProfileSkill.skill),
            selectinload(CreativeProfile.portfolio_projects),
            selectinload(CreativeProfile.work_experiences),
        )
    )

    if availability:
        query = query.where(CreativeProfile.availability == availability)
    if search:
        query = query.where(
            User.first_name.ilike(f"%{search}%")
            | User.last_name.ilike(f"%{search}%")
            | User.username.ilike(f"%{search}%")
            | User.member_id.ilike(f"%{search}%")
            | CreativeProfile.professional_headline.ilike(f"%{search}%")
            | CreativeProfile.bio.ilike(f"%{search}%")
        )

    result = await db.execute(
        query.order_by(CreativeProfile.profile_views.desc())
        .offset((page - 1) * per_page)
        .limit(per_page)
    )
    profiles = result.unique().scalars().all()

    return {
        "total": len(profiles),
        "page": page,
        "per_page": per_page,
        "items": [_format_creative(p, detailed=True) for p in profiles],
    }


@router.get("/projects")
async def list_public_projects(
    db: DBSession,
    response: Response,
    search: Optional[str] = None,
    category: Optional[str] = None,
    page: int = Query(1, ge=1),
    per_page: int = Query(24, ge=1, le=100),
):
    """Public stream of verified creatives' published portfolio projects."""
    response.headers["Cache-Control"] = "public, max-age=30, stale-while-revalidate=120"
    query = (
        select(PortfolioProject)
        .join(CreativeProfile, CreativeProfile.id == PortfolioProject.profile_id)
        .join(User, User.id == CreativeProfile.user_id)
        .where(
            PortfolioProject.is_public == True,
            CreativeProfile.is_public == True,
            User.status == AccountStatus.ACTIVE,
            User.role == UserRole.CREATIVE,
            User.deleted_at.is_(None),
        )
        .options(
            joinedload(PortfolioProject.category),
            joinedload(PortfolioProject.profile).joinedload(CreativeProfile.user),
            joinedload(PortfolioProject.profile)
            .selectinload(CreativeProfile.categories)
            .selectinload(CreativeProfileCategory.category),
        )
        .order_by(PortfolioProject.is_featured.desc(), PortfolioProject.created_at.desc())
    )

    if search and search.strip():
        q = f"%{search.strip()}%"
        query = query.where(
            PortfolioProject.title.ilike(q)
            | PortfolioProject.description.ilike(q)
            | User.first_name.ilike(q)
            | User.last_name.ilike(q)
            | User.username.ilike(q)
            | CreativeProfile.professional_headline.ilike(q)
        )

    result = await db.execute(query)
    all_projects = result.unique().scalars().all()

    if category and category.strip():
        cat_needle = category.strip().lower()
        filtered = []
        for proj in all_projects:
            proj_cat = (
                proj.category.name.lower()
                if getattr(proj, "category", None) and proj.category.name
                else ""
            )
            creator_cats = (
                [
                    c.category.name.lower()
                    for c in (proj.profile.categories or [])
                    if getattr(c, "category", None) and c.category.name
                ]
                if proj.profile
                else []
            )
            if cat_needle in proj_cat or any(cat_needle in cc for cc in creator_cats):
                filtered.append(proj)
        all_projects = filtered

    total = len(all_projects)
    start = (page - 1) * per_page
    paged = all_projects[start:start + per_page]

    items = []
    for proj in paged:
        profile = proj.profile
        user = profile.user if profile else None
        creator_categories = (
            [
                c.category.name
                for c in (profile.categories or [])
                if getattr(c, "category", None) and c.category.name
            ]
            if profile
            else []
        )
        category_name = (
            proj.category.name
            if getattr(proj, "category", None) and proj.category.name
            else (creator_categories[0] if creator_categories else None)
        )
        items.append({
            "id": str(proj.id),
            "title": proj.title,
            "description": proj.description,
            "cover_image_url": proj.cover_image_url,
            "project_url": proj.project_url,
            "tools_used": proj.tools_used or [],
            "is_featured": proj.is_featured,
            "created_at": proj.created_at.isoformat() if proj.created_at else None,
            "category_name": category_name,
            "creative_id": str(profile.id) if profile else None,
            "creator_name": f"{user.first_name} {user.last_name}".strip() if user else "Verified Creative",
            "creator_username": user.username if user else None,
            "creator_member_id": user.member_id if user else None,
            "creator_avatar_url": user.avatar_url if user else None,
            "creator_headline": profile.professional_headline if profile else None,
            "creator_location": profile.location if profile else None,
            "creator_categories": creator_categories,
        })

    return {
        "total": total,
        "page": page,
        "per_page": per_page,
        "items": items,
    }


@router.get("/creatives/{profile_id}")
async def get_public_creative(profile_id: str, db: DBSession):
    from sqlalchemy.orm import selectinload, joinedload
    from fastapi import HTTPException, status as http_status

    base_q = (
        select(CreativeProfile)
        .join(User, User.id == CreativeProfile.user_id)
        .where(
            User.status == AccountStatus.ACTIVE,
            CreativeProfile.is_public == True,
        )
        .options(
            joinedload(CreativeProfile.user),
            selectinload(CreativeProfile.categories).selectinload(CreativeProfileCategory.category),
            selectinload(CreativeProfile.skills).selectinload(CreativeProfileSkill.skill),
            selectinload(CreativeProfile.portfolio_projects),
            selectinload(CreativeProfile.work_experiences),
            selectinload(CreativeProfile.education),
        )
    )

    clean_ref = profile_id.strip()
    is_uuid = False
    try:
        UUID(clean_ref)
        is_uuid = True
    except ValueError:
        is_uuid = False

    if is_uuid:
        query = base_q.where(CreativeProfile.id == clean_ref)
    else:
        handle = clean_ref.lstrip("@").lower()
        query = base_q.where(
            (User.username == handle) | (func.upper(User.member_id) == clean_ref.upper())
        )

    result = await db.execute(query)
    profile = result.unique().scalar_one_or_none()
    if not profile:
        raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Creative profile not found.")

    profile.profile_views = (profile.profile_views or 0) + 1
    return _format_creative(profile, detailed=True)


@router.get("/announcements")
async def list_public_announcements(
    db: DBSession,
    response: Response,
    role: Optional[str] = None,
):
    response.headers["Cache-Control"] = "public, max-age=30, stale-while-revalidate=120"
    result = await db.execute(
        select(Announcement)
        .where(Announcement.is_active == True)
        .order_by(Announcement.created_at.desc())
        .limit(10)
    )
    items = result.scalars().all()
    filtered = []
    for a in items:
        if role and a.target_roles and role not in a.target_roles:
            continue
        filtered.append({
            "id": str(a.id),
            "title": a.title,
            "content": a.content,
            "target_roles": a.target_roles,
            "created_at": a.created_at.isoformat() if a.created_at else None,
        })
    return filtered


@router.get("/categories")
async def list_categories(db: DBSession, response: Response):
    response.headers["Cache-Control"] = "public, max-age=300, stale-while-revalidate=600"
    cached = _cache_get("public_categories")
    if cached is not None:
        return cached
    result = await db.execute(
        select(CreativeCategory).where(CreativeCategory.is_active == True).order_by(CreativeCategory.sort_order)
    )
    cats = result.scalars().all()
    payload = [
        {
            "id": str(c.id),
            "name": c.name,
            "slug": c.slug,
            "description": c.description,
            "icon": c.icon,
            "color": c.color,
        }
        for c in cats
    ]
    _cache_set("public_categories", payload, ttl_seconds=300)
    return payload


@router.get("/subscription-plans")
async def list_public_plans(db: DBSession, response: Response):
    response.headers["Cache-Control"] = "public, max-age=30, stale-while-revalidate=120"
    result = await db.execute(
        select(SubscriptionPlan)
        .where(SubscriptionPlan.is_active == True)
        .order_by(SubscriptionPlan.sort_order)
    )
    plans = result.scalars().all()
    return [
        {
            "id": str(p.id),
            "name": p.name,
            "slug": p.slug,
            "description": p.description,
            "target_role": p.target_role.value,
            "price_monthly": p.price_monthly,
            "price_yearly": p.price_yearly,
            "currency": p.currency,
            "features": p.features,
            "is_featured": p.is_featured,
        }
        for p in plans
    ]


# ─── Formatters ───────────────────────────────────────────────────────────────

def _format_job(job: Job, detailed: bool = False) -> dict:
    data = {
        "id": str(job.id),
        "title": job.title,
        "company_name": job.client.organisation_name if job.client else "Verified Studio",
        "company_logo": job.client.logo_url if job.client else None,
        "client_user_id": str(job.client.user_id) if job.client and job.client.user_id else None,
        "is_client_verified": job.client.is_verified if job.client else True,
        "category": {"id": str(job.category.id), "name": job.category.name} if job.category else None,
        "location": job.location,
        "country": job.country,
        "work_arrangement": job.work_arrangement.value if job.work_arrangement else None,
        "employment_type": job.employment_type.value if job.employment_type else None,
        "experience_level": job.experience_level.value if job.experience_level else None,
        "salary_min": job.salary_min,
        "salary_max": job.salary_max,
        "currency": job.currency,
        "is_salary_disclosed": job.is_salary_disclosed,
        "is_featured": job.is_featured,
        "description": job.description,
        "responsibilities": job.responsibilities,
        "requirements": job.requirements,
        "preferred_skills": job.preferred_skills,
        "custom_questions": job.custom_questions or [],
        "application_deadline": job.application_deadline.isoformat() if job.application_deadline else None,
        "published_at": job.published_at.isoformat() if job.published_at else None,
        "views_count": job.views_count,
        "applications_count": job.applications_count,
    }
    if detailed:
        data.update({
            "skills": [
                {"skill_id": str(s.skill_id) if s.skill_id else None, "custom": s.custom_skill, "required": s.is_required}
                for s in (job.skills or [])
            ],
        })
    return data


def _format_creative(
    profile: "CreativeProfile",
    detailed: bool = False,
    include_work_experiences: bool = True,
) -> dict:
    user = profile.user
    member_ref = user.member_id or str(profile.id)
    data = {
        "id": str(profile.id),
        "user_id": str(profile.user_id),
        "username": user.username,
        "member_id": user.member_id,
        "verification_url": f"{_public_site_url()}/verify/{member_ref}",
        "qr_svg_url": f"/api/v1/public/creatives/{member_ref}/qr.svg",
        "first_name": user.first_name,
        "last_name": user.last_name,
        "full_name": f"{user.first_name} {user.last_name}",
        "avatar_url": user.avatar_url,
        "professional_headline": profile.professional_headline,
        "location": profile.location,
        "country": profile.country,
        "availability": profile.availability.value if profile.availability else None,
        "hourly_rate_min": profile.hourly_rate_min,
        "hourly_rate_max": profile.hourly_rate_max,
        "currency": profile.currency,
        "categories": [
            {
                "id": str(c.category_id),
                "name": c.category.name if getattr(c, "category", None) else None,
                "is_primary": c.is_primary,
            }
            for c in (profile.categories or [])
        ],
        "profile_views": profile.profile_views,
    }
    if detailed:
        data.update({
            "bio": profile.bio,
            "years_experience": profile.years_experience,
            "skills": [
                {
                    "skill_id": str(s.skill_id) if s.skill_id else None,
                    "name": s.skill.name if getattr(s, "skill", None) else s.custom_skill,
                    "custom": s.custom_skill,
                }
                for s in (profile.skills or [])
            ],
            "portfolio_projects": [
                {
                    "id": str(p.id),
                    "title": p.title,
                    "cover_image_url": p.cover_image_url,
                    "project_url": p.project_url,
                    "tools_used": p.tools_used or [],
                    "description": p.description,
                }
                for p in (profile.portfolio_projects or []) if p.is_public
            ],
            "work_experiences": (
                [
                    {
                        "title": w.title,
                        "company": w.company,
                        "start_date": w.start_date.isoformat() if w.start_date else None,
                        "end_date": w.end_date.isoformat() if w.end_date else None,
                        "is_current": w.is_current,
                    }
                    for w in (profile.work_experiences or [])
                ]
                if include_work_experiences
                else []
            ),
            "website_url": profile.website_url,
            "linkedin_url": profile.linkedin_url,
            "behance_url": profile.behance_url,
            "instagram_url": profile.instagram_url,
            "twitter_url": profile.twitter_url,
            "github_url": profile.github_url,
            "dribbble_url": profile.dribbble_url,
        })
    return data
