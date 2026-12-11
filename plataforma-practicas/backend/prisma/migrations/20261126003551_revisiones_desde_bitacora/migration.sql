-- HU-15: completa quién y cuándo revisó los documentos que se revisaron antes de existir
-- las columnas revisadoEn y revisadoPorId. El dato sale de la bitácora (RN-09), donde
-- cada revisión quedó registrada como DOCUMENTO_APROBADO o DOCUMENTO_DEVUELTO.
UPDATE "Documento" AS d
SET "revisadoEn" = b."fecha", "revisadoPorId" = b."usuarioId"
FROM (
  SELECT DISTINCT ON ("entidadId") "entidadId", "fecha", "usuarioId"
  FROM "Bitacora"
  WHERE "entidad" = 'Documento' AND "accion" IN ('DOCUMENTO_APROBADO', 'DOCUMENTO_DEVUELTO')
  ORDER BY "entidadId", "fecha" DESC
) AS b
WHERE d."id" = b."entidadId" AND d."revisadoEn" IS NULL AND d."estado" <> 'EN_REVISION';
