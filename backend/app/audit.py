from app.models import AuditLog


def record(db, user, action, entity_type, entity_id, old="", new="", result="success"):
    """Append an administrative action to the audit log. Never expose a delete route."""
    db.add(AuditLog(
        actor_id=user.id, action=action, entity_type=entity_type, entity_id=entity_id,
        previous_value=str(old), new_value=str(new), result=result,
    ))
