"""
Database seeder — creates the initial super admin account, default categories, and subscription plans.
Run: python -m backend.app.db.seed
"""
import asyncio
import sys
import os

# Add backend to path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from app.db.session import engine, AsyncSessionLocal, Base
from app.core.config import settings
from app.core.security import get_password_hash
from app.core.enums import UserRole, AccountStatus
from app.models import User, CreativeCategory, SubscriptionPlan
from sqlalchemy import select
import logging

logger = logging.getLogger(__name__)


DEFAULT_CATEGORIES = [
    {"name": "Graphic Design", "slug": "graphic-design", "icon": "palette", "color": "#7957F5", "sort_order": 1},
    {"name": "UI/UX Design", "slug": "ui-ux-design", "icon": "monitor", "color": "#9B7CF7", "sort_order": 2},
    {"name": "Photography", "slug": "photography", "icon": "camera", "color": "#F8E7F0", "sort_order": 3},
    {"name": "Videography", "slug": "videography", "icon": "video", "color": "#E9DFFF", "sort_order": 4},
    {"name": "Film Production", "slug": "film-production", "icon": "film", "color": "#7957F5", "sort_order": 5},
    {"name": "Animation & Motion Graphics", "slug": "animation-motion-graphics", "icon": "play-circle", "color": "#9B7CF7", "sort_order": 6},
    {"name": "Music & Audio Production", "slug": "music-audio-production", "icon": "music", "color": "#F8E7F0", "sort_order": 7},
    {"name": "Singing & Performing Arts", "slug": "singing-performing-arts", "icon": "mic", "color": "#E9DFFF", "sort_order": 8},
    {"name": "Writing & Content Creation", "slug": "writing-content-creation", "icon": "pen-tool", "color": "#7957F5", "sort_order": 9},
    {"name": "Fashion & Modelling", "slug": "fashion-modelling", "icon": "star", "color": "#9B7CF7", "sort_order": 10},
    {"name": "Fashion Design", "slug": "fashion-design", "icon": "scissors", "color": "#F8E7F0", "sort_order": 11},
    {"name": "Software Development", "slug": "software-development", "icon": "code", "color": "#E9DFFF", "sort_order": 12},
    {"name": "Web Development", "slug": "web-development", "icon": "globe", "color": "#7957F5", "sort_order": 13},
    {"name": "AI & Technology", "slug": "ai-technology", "icon": "cpu", "color": "#9B7CF7", "sort_order": 14},
    {"name": "Illustration & Digital Art", "slug": "illustration-digital-art", "icon": "feather", "color": "#F8E7F0", "sort_order": 15},
    {"name": "Branding & Marketing", "slug": "branding-marketing", "icon": "trending-up", "color": "#E9DFFF", "sort_order": 16},
    {"name": "Social Media Management", "slug": "social-media-management", "icon": "share-2", "color": "#7957F5", "sort_order": 17},
    {"name": "Event Production", "slug": "event-production", "icon": "calendar", "color": "#9B7CF7", "sort_order": 18},
    {"name": "Architecture & Interior Design", "slug": "architecture-interior-design", "icon": "home", "color": "#F8E7F0", "sort_order": 19},
    {"name": "Other Creative Disciplines", "slug": "other-creative", "icon": "more-horizontal", "color": "#777386", "sort_order": 20},
]

DEFAULT_SUBSCRIPTION_PLANS = [
    {
        "name": "Creative Free",
        "slug": "creative-free",
        "description": "Get started as a creative professional on Ze: Creatives.",
        "target_role": UserRole.CREATIVE,
        "price_monthly": 0.0,
        "price_yearly": 0.0,
        "features": ["Create a professional profile", "Apply to 5 jobs per month", "Basic portfolio (3 projects)", "Community access"],
        "limits": {"job_applications_per_month": 5, "portfolio_projects": 3},
        "sort_order": 1,
    },
    {
        "name": "Creative Pro",
        "slug": "creative-pro",
        "description": "Unlock your full creative potential with unlimited access.",
        "target_role": UserRole.CREATIVE,
        "price_monthly": 9.99,
        "price_yearly": 89.99,
        "features": ["Unlimited job applications", "Unlimited portfolio projects", "Featured profile listing", "Priority support", "Analytics dashboard", "Custom URL"],
        "limits": {"job_applications_per_month": -1, "portfolio_projects": -1},
        "sort_order": 2,
        "is_featured": True,
    },
    {
        "name": "Client Starter",
        "slug": "client-starter",
        "description": "Start hiring creative talent for your projects.",
        "target_role": UserRole.CLIENT,
        "price_monthly": 0.0,
        "price_yearly": 0.0,
        "features": ["Post 2 jobs per month", "Access creative directory", "Basic applicant management"],
        "limits": {"jobs_per_month": 2},
        "sort_order": 3,
    },
    {
        "name": "Client Pro",
        "slug": "client-pro",
        "description": "Scale your creative hiring with powerful tools.",
        "target_role": UserRole.CLIENT,
        "price_monthly": 29.99,
        "price_yearly": 269.99,
        "features": ["Unlimited job postings", "Featured job listings", "Advanced applicant filtering", "Priority support", "Team collaboration", "Hiring analytics"],
        "limits": {"jobs_per_month": -1},
        "sort_order": 4,
        "is_featured": True,
    },
]


async def seed():
    """Run database seeding (Super Admin, Categories, and Subscription Plans only)."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async with AsyncSessionLocal() as db:
        # ─── Super Admin ────────────────────────────────────────────────────
        existing_admin = await db.scalar(
            select(User).where(User.email == settings.ADMIN_SEED_EMAIL)
        )
        if not existing_admin:
            admin = User(
                email=settings.ADMIN_SEED_EMAIL,
                hashed_password=get_password_hash(settings.ADMIN_SEED_PASSWORD),
                first_name="Platform",
                last_name="Administrator",
                role=UserRole.SUPER_ADMIN,
                status=AccountStatus.ACTIVE,
                is_email_verified=True,
            )
            db.add(admin)
            logger.info(f"✅ Super admin created: {settings.ADMIN_SEED_EMAIL}")
        else:
            logger.info(f"ℹ️  Super admin already exists: {settings.ADMIN_SEED_EMAIL}")

        # ─── Creative Categories ─────────────────────────────────────────────
        for cat_data in DEFAULT_CATEGORIES:
            existing = await db.scalar(
                select(CreativeCategory).where(CreativeCategory.slug == cat_data["slug"])
            )
            if not existing:
                category = CreativeCategory(**cat_data)
                db.add(category)

        logger.info("✅ Creative categories seeded.")

        # ─── Subscription Plans ──────────────────────────────────────────────
        for plan_data in DEFAULT_SUBSCRIPTION_PLANS:
            existing = await db.scalar(
                select(SubscriptionPlan).where(SubscriptionPlan.slug == plan_data["slug"])
            )
            if not existing:
                plan = SubscriptionPlan(**plan_data)
                db.add(plan)

        logger.info("✅ Subscription plans seeded.")

        await db.commit()
        logger.info("🎉 Database seeding complete.")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    asyncio.run(seed())
