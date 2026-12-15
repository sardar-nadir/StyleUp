# Looks

Professional catalogue of captions, descriptions, verified portfolio images
and optional service links. Files and signed URLs belong to the Media module.

Tables: `looks`, `look_media` (ordered, at most 10 per Look), `look_services`.
Media on a Look must be owned by the Look's professional (trigger
`look_media_owner_check`), and tagged services must belong to the same
professional and world (composite foreign keys). A published Look requires
`published_at`. Archive preserves the Look and any historical references.
