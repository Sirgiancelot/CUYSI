"""Verifica que cada chunk /_next/static referenciado por el HTML servido
exista realmente en el build standalone (detección del bug Turbopack).
Mapa real: URL /_next/<ruta>  ->  .next/standalone/.next/<ruta>"""
import re
import os
import urllib.request

html = urllib.request.urlopen('http://127.0.0.1:3000/', timeout=10).read().decode()
urls = set(re.findall(r'/_next/static/[^"\'\)\s]+', html))
base = '/home/z/my-project/.next/standalone/.next'
faltan = []
for u in urls:
    rel = u[len('/_next/'):]  # static/chunks/xxx.js
    if not os.path.exists(os.path.join(base, rel)):
        faltan.append(u)
print('chunks referenciados:', len(urls))
print('FALTANTES:', len(faltan))
for f in sorted(faltan)[:10]:
    print(' -', f)
