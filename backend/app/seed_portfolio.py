"""Idempotent sample portfolio entries.

Inserts only rows whose slug does not exist yet; never updates or deletes.
Run from the backend application root, after Alembic and seed_admin:

    python -m app.seed_portfolio

The entries are illustrative placeholders. Replace or unpublish them from
Admin > Portfolio once real, client-approved projects are available.
cover_path is left empty on purpose so the public pages fall back to the
built-in image for each service type.
"""

from sqlalchemy import inspect, select

from app.db import SessionLocal, engine
from app.models import PortfolioItem, User

SAMPLE_PROJECTS = [
    {
        "slug": "festival-awareness-sms-campaign",
        "title": "Festival awareness SMS campaign",
        "service_type": "bulk_sms",
        "summary": "A multi-wave SMS campaign with validated contact lists, scheduled sends and delivery reporting.",
        "body": (
            "The brief\n"
            "A seasonal campaign needed to reach a large audience quickly with short, clear messages.\n\n"
            "What we did\n"
            "We validated and de-duplicated the contact list, drafted message variants for review, and scheduled "
            "the sends in controlled batches after client approval.\n\n"
            "The outcome\n"
            "Every wave was approved before sending, and the client received a delivery summary once the "
            "campaign finished."
        ),
    },
    {
        "slug": "brand-launch-video-edit",
        "title": "Brand launch video edit",
        "service_type": "video_editing",
        "summary": "A short launch film cut from raw footage, with motion graphics, subtitles and colour grading.",
        "body": (
            "The brief\n"
            "Raw footage from a two-day shoot had to become a polished launch video for social and web.\n\n"
            "What we did\n"
            "We built the story in the edit, added motion titles and subtitles, graded the footage for a "
            "consistent look and exported versions for each platform.\n\n"
            "The outcome\n"
            "The client approved the cut in two review rounds and received final files in every required format."
        ),
    },
    {
        "slug": "monthly-social-content-system",
        "title": "Monthly social content system",
        "service_type": "social_media",
        "summary": "A repeatable set of post, story and carousel templates for a consistent monthly publishing rhythm.",
        "body": (
            "The brief\n"
            "The client's social feed looked different from post to post and took too long to produce.\n\n"
            "What we did\n"
            "We designed a flexible template set sized for each platform, agreed a monthly content plan and "
            "prepared posts for approval ahead of publishing.\n\n"
            "The outcome\n"
            "A recognisable feed and a predictable monthly workflow from request to approved content."
        ),
    },
    {
        "slug": "product-photo-retouching",
        "title": "Product photo retouching",
        "service_type": "photo_editing",
        "summary": "Background removal, colour correction and detail retouching for a full product catalogue.",
        "body": (
            "The brief\n"
            "A catalogue of product photos shot in mixed lighting needed to look consistent for web and print.\n\n"
            "What we did\n"
            "We removed backgrounds, matched colour and exposure across the set and retouched surface detail.\n\n"
            "The outcome\n"
            "A uniform catalogue delivered as web-ready and print-ready files."
        ),
    },
    {
        "slug": "community-event-poster-series",
        "title": "Community event poster series",
        "service_type": "graphic_design",
        "summary": "A poster, banner and flyer family built from one visual identity, delivered print-ready.",
        "body": (
            "The brief\n"
            "An event needed matching print and digital materials produced to a tight timeline.\n\n"
            "What we did\n"
            "We developed one visual direction and applied it across posters, banners and flyers, then prepared "
            "print-ready artwork with the correct sizes and bleed.\n\n"
            "The outcome\n"
            "A consistent set of materials, approved in one round and delivered ready for the printer."
        ),
    },
    {
        "slug": "lead-generation-ad-creative",
        "title": "Lead generation ad creative",
        "service_type": "advertising",
        "summary": "Ad creative variants for a lead generation campaign, prepared for review and authorized publishing.",
        "body": (
            "The brief\n"
            "A campaign needed several ad variants to test different messages with the same audience.\n\n"
            "What we did\n"
            "We produced creative in the required formats for each placement, and prepared the set for client "
            "review and authorized publishing.\n\n"
            "The outcome\n"
            "A tested set of ad creatives with clear approval checkpoints before anything went live."
        ),
    },
    {
        "slug": "custom-digital-project",
        "title": "Custom digital project",
        "service_type": "custom",
        "summary": "A flexible, one-off request scoped with the client and delivered through the same approval process.",
        "body": (
            "The brief\n"
            "Some requests do not fit a standard service. This project combined several creative tasks into one.\n\n"
            "What we did\n"
            "We reviewed the goal, agreed the scope in a proposal and tracked each deliverable in the client portal.\n\n"
            "The outcome\n"
            "One clear plan, visible progress and a single set of final deliverables."
        ),
    },
]


def main() -> None:
    if "portfolio_items" not in set(inspect(engine).get_table_names()):
        raise SystemExit(
            "Database schema is not initialized. Run 'python -m alembic upgrade head' first."
        )

    db = SessionLocal()
    try:
        owner = db.scalar(
            select(User).where(User.role.in_(("super_admin", "admin"))).order_by(User.id)
        )
        if owner is None:
            raise SystemExit("No administrator exists yet. Run 'python -m app.seed_admin' first.")

        existing = set(db.scalars(select(PortfolioItem.slug)).all())
        added = 0
        for project in SAMPLE_PROJECTS:
            if project["slug"] in existing:
                continue
            db.add(PortfolioItem(**project, cover_path="", is_published=True, created_by=owner.id))
            added += 1
        db.commit()
        print(f"Portfolio seed complete: {added} added, {len(SAMPLE_PROJECTS) - added} already present.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
