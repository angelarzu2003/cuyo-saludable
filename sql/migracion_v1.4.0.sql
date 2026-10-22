-- =========================================
-- Migración a v1.4.0 (foto de cada cuyo) SIN borrar los datos.
-- Úsala si ya tienes la base cuyo_app de la v1.3.0.
-- (Si vienes de una versión anterior, aplica antes migracion_v1.3.0.sql.)
-- =========================================

USE `cuyo_app`;

ALTER TABLE `cuyos`
  ADD COLUMN `photo` MEDIUMBLOB NULL COMMENT 'Foto del cuyo (JPG/PNG/WEBP, máx. 512 KB)' AFTER `weight_g`,
  ADD COLUMN `photo_type` VARCHAR(20) NULL COMMENT 'Tipo MIME de la foto, ej. image/jpeg' AFTER `photo`;
