#!/bin/sh
# Creates one database per service, each owned by its own account (least privilege):
# a service can only reach its own data. PostgreSQL runs this script once, on an empty volume.
set -e

create_database() {
  # psql variables (:"name", :'password') are quoted by psql itself: no SQL injection.
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
    -v name="$1" -v password="$2" <<'SQL'
CREATE ROLE :"name" LOGIN PASSWORD :'password';
CREATE DATABASE :"name" OWNER :"name";
REVOKE ALL ON DATABASE :"name" FROM PUBLIC;
SQL
}

create_database catalog "${CATALOG_DB_PASSWORD:?missing}"
create_database notification "${NOTIFICATION_DB_PASSWORD:?missing}"
create_database fraud "${FRAUD_DB_PASSWORD:?missing}"
create_database keycloak "${KEYCLOAK_DB_PASSWORD:?missing}"
