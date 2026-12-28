# 🎵 Almanaque de música chilena 2026

![HTML, CSS y JavaScript](https://img.shields.io/badge/web-sin%20build-blue) ![Python](https://img.shields.io/badge/Python-3-blue?logo=python) ![Licencia](https://img.shields.io/badge/licencia-MIT-green)

> Qué discos chilenos recomendaron las listas de 2026 y cuáles se repiten, con buscador y recomendador según tus gustos.

**[Probar en línea](https://almanaque-musica-chilena.netlify.app)**

![Pantalla principal del almanaque: resumen, pestañas, buscador y filtros por género](docs/img/discos.png)

## ✨ Qué incluye

- **1.084 menciones**, 516 obras y 477 artistas, desde 50 publicaciones de Instagram y 14 listas de prensa.
- **Ranking ponderado** (Borda normalizado): premia los puestos altos y no solo la cantidad de listas.
- **Sitio estático** con buscador, filtros, fichas por artista y recomendador.
- **Cada dato con su fuente:** toda mención enlaza a la publicación original.

## 🔄 Cómo funciona

![Arquitectura: publicaciones y prensa se convierten en menciones, se calcula el ranking y lo muestra un sitio estático](docs/img/arquitectura.png)

## 🚀 Uso

Necesitas Python 3. Desde la raíz del repositorio:

```bash
python3 -m http.server 8000 --directory web
# abrir http://127.0.0.1:8000
```

Para recalcular el ranking desde los datos:

```bash
python3 scripts/ponderado.py   # escribe data/ponderado.json
```

## 🗂️ Estructura

```
web/           sitio (index.html, app.js, data.js, estilos)
data/          menciones, fuentes y ranking
scripts/       cálculo del ranking
docs/          diagrama y captura
```

## ⚠️ Limitaciones

- Es una foto fija al 26 de diciembre de 2026.
- No incluye los textos de las publicaciones ni de las reseñas: solo artista, obra, posición, lista y enlace.
- No incluye el proceso de extracción: `data.js` no se puede regenerar desde este repositorio.
- La extracción usó OCR y agentes de IA; puede haber errores. La fuente original manda.
- Las portadas se cargan desde Deezer, por lo que necesitan internet.

## ⚖️ Licencia

El código está bajo [MIT](LICENSE). Las listas y las recomendaciones son de sus autores; las portadas, de sus titulares. Si eres autor y quieres que se quite tu lista, abre un issue.

## 👤 Autoría

Proyecto de Enrique Fernández Mora (@bioodev). El código y la extracción de datos se hicieron con agentes de IA, bajo su dirección.
