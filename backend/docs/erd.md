# Entity-relationship diagram

Generated from the Drizzle schema by `npm run docs:erd`. Do not edit by hand.
29 tables. `PK` primary key, `FK` foreign key, `UK` unique.
Relationship labels are the foreign-key columns; a composite key shows as
`a+b`. `|o` on the parent side means the reference is optional.

Rules that a diagram cannot show (exclusion constraint, triggers, partial
indexes, check constraints) are described in [database.md](database.md).

```mermaid
erDiagram
  accounts {
    uuid id PK
    text account_id
    text provider_id
    uuid user_id FK
    text access_token
    text refresh_token
    text id_token
    timestamptz access_token_expires_at
    timestamptz refresh_token_expires_at
    text scope
    text password
    timestamptz created_at
    timestamptz updated_at
  }
  audit_logs {
    uuid id PK
    uuid actor_user_id FK
    user_role actor_role
    text action
    text resource_type
    text resource_id
    text request_id
    jsonb metadata
    timestamptz created_at
  }
  availability_exceptions {
    uuid id PK
    uuid professional_id FK
    uuid location_id FK
    date date
    availability_exception_type type
    time start_time
    time end_time
    text reason
    timestamptz created_at
    timestamptz updated_at
  }
  beauty_worlds {
    uuid id PK
    text slug UK
    text name
    text description
    smallint sort_order
    boolean booking_enabled
    boolean content_enabled
    boolean waitlist_enabled
    timestamptz created_at
    timestamptz updated_at
  }
  booking_references {
    uuid id PK
    uuid booking_id FK
    uuid media_id FK
    uuid look_id FK
    text look_title_snapshot
    smallint position
    timestamptz created_at
  }
  booking_status_history {
    uuid id PK
    uuid booking_id FK
    booking_status from_status
    booking_status to_status
    uuid changed_by_user_id FK
    text reason
    timestamptz created_at
  }
  bookings {
    uuid id PK
    uuid client_user_id FK
    uuid professional_id FK
    uuid service_id FK
    uuid world_id FK
    uuid location_id FK
    jsonb location_snapshot
    uuid look_id FK
    booking_status status
    timestamptz starts_at
    timestamptz ends_at
    text service_name
    integer service_duration_minutes
    integer price_minor
    char currency
    text client_note
    timestamptz cancelled_at
    uuid cancelled_by_user_id FK
    text cancellation_reason
    text idempotency_key
    text request_fingerprint
    timestamptz pending_expires_at
    timestamptz created_at
    timestamptz updated_at
  }
  client_profiles {
    uuid id PK
    uuid user_id FK,UK
    text display_name
    text bio
    text city
    uuid avatar_media_id FK
    boolean is_public
    timestamptz created_at
    timestamptz updated_at
  }
  client_worlds {
    uuid client_id PK,FK
    uuid world_id PK,FK
    timestamptz created_at
  }
  contact_messages {
    uuid id PK
    text topic
    text role
    text message
    text name
    text email
    timestamp_with_time_zone created_at
  }
  glow_ids {
    uuid id PK
    uuid user_id FK,UK
    text glow_id UK
    timestamptz created_at
  }
  look_media {
    uuid look_id PK,FK
    uuid media_id PK,FK
    smallint position
    timestamptz created_at
  }
  look_services {
    uuid look_id PK,FK
    uuid service_id PK,FK
    uuid professional_id FK
    uuid world_id FK
    timestamptz created_at
  }
  looks {
    uuid id PK
    text public_id UK
    uuid professional_id FK
    uuid world_id FK
    text title
    text description
    jsonb cover_crop
    look_status status
    look_visibility visibility
    timestamptz published_at
    timestamptz created_at
    timestamptz updated_at
  }
  media_assets {
    uuid id PK
    uuid owner_id FK
    media_kind kind
    media_status status
    media_visibility visibility
    text storage_key UK
    text mime_type
    bigint size_bytes
    integer width
    integer height
    text checksum_sha256
    text rejection_reason
    timestamptz verified_at
    timestamptz deleted_at
    text purpose
    timestamptz upload_expires_at
    timestamptz cleanup_after
    integer staging_bytes
    bigint reserved_bytes
    boolean verification_attempted
    timestamptz created_at
    timestamptz updated_at
  }
  media_usage_counters {
    text key PK
    bigint count
  }
  notification_recipients {
    uuid notification_id PK,FK
    uuid user_id PK,FK
  }
  notifications {
    uuid id PK
    uuid sender_id FK
    text title
    text message
    timestamp_with_time_zone created_at
  }
  professional_locations {
    uuid id PK
    uuid professional_id FK
    text label
    text address_line1
    text address_line2
    text city
    text region
    text postal_code
    char country_code
    float8 latitude
    float8 longitude
    boolean is_address_public
    boolean is_primary
    boolean is_active
    timestamptz created_at
    timestamptz updated_at
  }
  professional_profiles {
    uuid id PK
    uuid user_id FK,UK
    text slug UK
    text display_name
    text bio
    text business_name
    text website_url
    text timezone
    uuid avatar_media_id FK
    boolean is_public
    timestamptz created_at
    timestamptz updated_at
  }
  professional_worlds {
    uuid professional_id PK,FK
    uuid world_id PK,FK
    timestamptz created_at
  }
  rate_limits {
    uuid id PK
    text key UK
    integer count
    bigint last_request
  }
  services {
    uuid id PK
    uuid professional_id FK
    uuid world_id FK
    text name
    text description
    integer price_minor
    char currency
    integer duration_minutes
    boolean is_active
    timestamptz created_at
    timestamptz updated_at
  }
  sessions {
    uuid id PK
    timestamptz expires_at
    text token UK
    timestamptz created_at
    timestamptz updated_at
    text ip_address
    text user_agent
    uuid user_id FK
  }
  users {
    uuid id PK
    text name
    text email UK
    boolean email_verified
    text image
    user_role role
    user_status status
    timestamptz disabled_at
    timestamptz deleted_at
    timestamptz created_at
    timestamptz updated_at
  }
  verifications {
    uuid id PK
    text identifier
    text value
    timestamptz expires_at
    timestamptz created_at
    timestamptz updated_at
  }
  working_hours {
    uuid id PK
    uuid professional_id FK
    uuid location_id FK
    smallint day_of_week
    time start_time
    time end_time
    timestamptz created_at
    timestamptz updated_at
  }
  world_waitlist {
    uuid id PK
    uuid world_id FK
    uuid user_id FK
    waitlist_participant_type participant_type
    timestamptz notified_at
    timestamptz created_at
  }
  world_waitlist_emails {
    uuid id PK
    uuid world_id FK
    text email
    timestamp_with_time_zone created_at
  }
  users ||--o{ accounts : "user_id"
  users |o--o{ audit_logs : "actor_user_id"
  professional_profiles ||--o{ availability_exceptions : "professional_id"
  professional_locations |o--o{ availability_exceptions : "location_id+professional_id"
  bookings ||--o{ booking_references : "booking_id"
  media_assets ||--o{ booking_references : "media_id"
  looks |o--o{ booking_references : "look_id"
  bookings ||--o{ booking_status_history : "booking_id"
  users |o--o{ booking_status_history : "changed_by_user_id"
  users ||--o{ bookings : "client_user_id"
  looks |o--o{ bookings : "look_id"
  users |o--o{ bookings : "cancelled_by_user_id"
  services ||--o{ bookings : "service_id+professional_id+world_id"
  professional_locations |o--o{ bookings : "location_id+professional_id"
  users ||--o| client_profiles : "user_id"
  media_assets |o--o{ client_profiles : "avatar_media_id"
  client_profiles ||--o{ client_worlds : "client_id"
  beauty_worlds ||--o{ client_worlds : "world_id"
  users ||--o| glow_ids : "user_id"
  looks ||--o{ look_media : "look_id"
  media_assets ||--o{ look_media : "media_id"
  looks ||--o{ look_services : "look_id+professional_id+world_id"
  services ||--o{ look_services : "service_id+professional_id+world_id"
  professional_worlds ||--o{ looks : "professional_id+world_id"
  users ||--o{ media_assets : "owner_id"
  notifications ||--o{ notification_recipients : "notification_id"
  users ||--o{ notification_recipients : "user_id"
  users ||--o{ notifications : "sender_id"
  professional_profiles ||--o{ professional_locations : "professional_id"
  users ||--o| professional_profiles : "user_id"
  media_assets |o--o{ professional_profiles : "avatar_media_id"
  professional_profiles ||--o{ professional_worlds : "professional_id"
  beauty_worlds ||--o{ professional_worlds : "world_id"
  professional_worlds ||--o{ services : "professional_id+world_id"
  users ||--o{ sessions : "user_id"
  professional_profiles ||--o{ working_hours : "professional_id"
  professional_locations |o--o{ working_hours : "location_id+professional_id"
  beauty_worlds ||--o{ world_waitlist : "world_id"
  users ||--o{ world_waitlist : "user_id"
  beauty_worlds ||--o{ world_waitlist_emails : "world_id"
```
