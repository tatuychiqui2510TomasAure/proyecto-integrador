-- CreateEnum
CREATE TYPE "TipoEvaluacion" AS ENUM ('EMPRESA', 'COORDINACION');

-- AlterTable
ALTER TABLE "Practica" ADD COLUMN     "pazYSalvoCodigo" TEXT,
ADD COLUMN     "pazYSalvoEn" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "Evaluacion" (
    "id" SERIAL NOT NULL,
    "practicaId" INTEGER NOT NULL,
    "tipo" "TipoEvaluacion" NOT NULL,
    "evaluadorId" INTEGER NOT NULL,
    "criterios" JSONB NOT NULL,
    "nota" DECIMAL(3,2) NOT NULL,
    "fortalezas" TEXT,
    "aspectosMejorar" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Evaluacion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Evaluacion_practicaId_tipo_key" ON "Evaluacion"("practicaId", "tipo");

-- CreateIndex
CREATE UNIQUE INDEX "Practica_pazYSalvoCodigo_key" ON "Practica"("pazYSalvoCodigo");

-- AddForeignKey
ALTER TABLE "Evaluacion" ADD CONSTRAINT "Evaluacion_practicaId_fkey" FOREIGN KEY ("practicaId") REFERENCES "Practica"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Evaluacion" ADD CONSTRAINT "Evaluacion_evaluadorId_fkey" FOREIGN KEY ("evaluadorId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

