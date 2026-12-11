import { config } from "./config";
import { crearApp } from "./app";
import { programarAvisosConvenios } from "./modulos/convenios/convenios.servicio";

crearApp().listen(config.puerto, () => {
  console.log(`API de prácticas escuchando en http://localhost:${config.puerto}/api`);
  programarAvisosConvenios();
});
