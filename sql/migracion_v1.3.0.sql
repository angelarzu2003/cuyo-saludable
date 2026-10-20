-- =========================================
-- Migración a v1.3.0 (sincronización offline) SIN borrar los datos.
-- Úsala solo si ya tienes la base cuyo_app de una versión anterior.
-- (sql/cuyo_app.sql ya incluye estos cambios, pero borra y recrea la base.)
--
-- client_id: UUID que la app genera para cada operación hecha sin conexión.
-- Si la sincronización reenvía la misma operación, el servidor la reconoce y no la duplica.
-- =========================================

USE `cuyo_app`;

ALTER TABLE `cuyos`
  ADD COLUMN `client_id` CHAR(36) NULL
    COMMENT 'UUID de la app al crearlo sin conexión (evita duplicados al sincronizar)' AFTER `weight_g`,
  ADD UNIQUE KEY `uq_cuyos_client_id` (`user_id`, `client_id`);

ALTER TABLE `evaluations`
  ADD COLUMN `client_id` CHAR(36) NULL
    COMMENT 'UUID de la app al evaluar sin conexión (evita duplicados al sincronizar)' AFTER `level`,
  ADD UNIQUE KEY `uq_evaluations_client_id` (`client_id`);
