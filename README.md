**Español** · [English](README.en.md)

# Ebenezer · Diario de oración de Charis

[**Abrir Ebenezer**](https://opencharis.github.io/ebenezer/#/es) · [Descargar APK](https://github.com/OpenCharis/ebenezer/releases/download/v0.3.4/Ebenezer-0.3.4.apk) · [Privacidad](PRIVACIDAD.md) · [Informar de un problema](https://github.com/OpenCharis/ebenezer/issues/new)

«Oraré por ti.» Lo decimos de corazón y luego se nos olvida. Ebenezer te muestra cada día a tres personas de tu lista, empezando por las que llevan más tiempo esperando. Ora, toca «He orado» y, si quieres, apunta una línea. Meses después, la app te enseña aquella nota junto a la última.

No cuenta oraciones ni días seguidos, no te riñe si faltas y no decide si una oración fue respondida. Es gratis, sin anuncios y sin cuenta, en español e inglés.

![La pantalla «Hoy» en un ordenador: el menú a la izquierda, tres tarjetas altas de color y el botón «Orar ahora» junto al título.](docs/previews/computer-es.png)

**Es una beta.** Lo que escribes se guarda solo en la app o en el navegador que uses, así que guarda una copia de vez en cuando desde «Ajustes». Falta probarla más en móviles reales. Si abres una incidencia, no escribas nombres ni motivos de oración: la puede leer cualquiera.

## En el móvil

| Hoy | Una persona | Orar ahora | Recuerdos |
| --- | --- | --- | --- |
| ![Pantalla «Hoy» con la pregunta «¿Por quién oras hoy?» y tres tarjetas de color.](docs/previews/today-es.png) | ![Página de Marta, en amarillo, con el botón «He orado» y sus notas de los últimos meses.](docs/previews/person-es.png) | ![«Orar ahora» a pantalla completa, con el nombre de Marta y sus últimas notas.](docs/previews/pray-es.png) | ![«Recuerdos» con una nota de hace meses y la última de la misma persona.](docs/previews/memories-es.png) |

Las personas de las imágenes son inventadas.

## Instalar

**Web.** Después de abrirla una vez funciona sin internet. Para instalarla en un iPhone o iPad, ábrela en Safari, toca «Compartir» y «Añadir a pantalla de inicio». En Android y en el ordenador, usa «Instalar» en el menú del navegador.

**App de Android.** Descarga [Ebenezer-0.3.4.apk](https://github.com/OpenCharis/ebenezer/releases/download/v0.3.4/Ebenezer-0.3.4.apk) y ábrelo en un teléfono con Android 8 o posterior. Android avisará de que no viene de una tienda y pedirá permiso para instalarlo. Después puedes retirar ese permiso. La app no tiene permiso de internet.

La app y la web guardan las notas por separado. Para pasarlas de una a otra, guarda una copia en «Ajustes» y restáurala en la otra.

Puedes comprobar la descarga con las [sumas SHA-256](https://github.com/OpenCharis/ebenezer/releases/download/v0.3.4/SHA256SUMS). Esta es la huella del certificado, que `apksigner verify --print-certs` muestra sobre el APK:

```text
1a887f1deb9df0ddb750358d8a6f61c3438c33d7b023aed487354aac9891c610
```

## Desarrollo

No hay paquetes que instalar. Abre [prototype/index.html](prototype/index.html) en el navegador o sirve la carpeta para probar también el uso sin conexión en `http://localhost:8090`:

```sh
python3 -m http.server 8090 --directory prototype
```

Con Node.js 22 o posterior:

```sh
node tools/bundle.mjs
node tests/check.mjs
node tools/web.mjs
```

- `bundle.mjs` actualiza la lista de archivos que se guardan para usarla sin conexión. Ejecútalo después de cada cambio. También crea `output/ebenezer-prueba.html`, la app en un solo archivo.
- `check.mjs` revisa las dos traducciones, las reglas que eligen personas y recuerdos, el contraste, la copia, los permisos de Android y que el código no envíe nada.
- `web.mjs` deja en `output/web/` la web que se sube a la rama `gh-pages`.

La app de Android usa los mismos archivos, sin permiso de internet. Con Gradle 9.8, Java 17 o posterior y el SDK de Android 37 puedes crear una de prueba, que no sirve para publicar:

```sh
gradle -p android :app:assemblePreview
```

Lee las [reglas del proyecto](AGENTS.md) y cómo [colaborar con Charis](https://github.com/OpenCharis/.github/blob/main/CONTRIBUTING.md).

## Licencias

[Código MIT](LICENSE) · [Textos propios CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.es) · [Marca y material de terceros](NOTICE.md)

Los versículos están copiados sin cambios. El icono y los símbolos están dibujados para este proyecto.

El nombre viene de 1 Samuel 7:12. Samuel levantó una piedra para recordar hasta dónde habían llegado con la ayuda de Dios, y la llamó Eben-ezer.
