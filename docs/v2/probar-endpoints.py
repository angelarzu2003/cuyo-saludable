"""
Recorre los 14 endpoints de la API y los casos de error, y guarda cada petición con su respuesta real
(con estas respuestas se escribió ENDPOINTS.md).

Uso:  API_URL=http://localhost/proyecto/api python probar-endpoints.py salida.json foto.jpg
Ojo: crea y luego elimina un cuyo "Copito" y una evaluación; úsalo en una base de prueba.
"""
import base64
import json
import os
import sys
import urllib.request

B = os.environ.get('API_URL', 'http://localhost/proyecto/api')
OUT = sys.argv[1]
PHOTO = sys.argv[2]
results = []
token = None


def call(name, method, path, body=None, auth=True, headers=None):
    h = {'Content-Type': 'application/json'}
    if auth and token:
        h['Authorization'] = 'Bearer ' + token
    h.update(headers or {})
    data = json.dumps(body, ensure_ascii=False).encode() if body is not None else None
    req = urllib.request.Request(B + path, method=method, data=data, headers=h)
    try:
        with urllib.request.urlopen(req) as r:
            status, payload = r.status, json.loads(r.read() or b'null')
    except urllib.error.HTTPError as e:
        status, payload = e.code, json.loads(e.read() or b'null')
    results.append({'name': name, 'method': method, 'path': path, 'body': body, 'status': status, 'response': payload})
    return status, payload


call('health', 'GET', '/health', auth=False)
call('login-mal', 'POST', '/auth/login', {'email': 'demo@correo.com', 'password': 'incorrecta'}, auth=False)
s, d = call('login', 'POST', '/auth/login', {'email': 'demo@correo.com', 'password': '123456'}, auth=False)
token = d['token']
call('sin-token', 'GET', '/cuyos', auth=False)
call('foods', 'GET', '/foods')
call('cuyos-list', 'GET', '/cuyos')
call('cuyo-get', 'GET', '/cuyos/1')
call('cuyo-404', 'GET', '/cuyos/999')
photo = 'data:image/jpeg;base64,' + base64.b64encode(open(PHOTO, 'rb').read()).decode()
call('cuyo-create', 'POST', '/cuyos', {'name': 'Copito', 'sex': 'macho', 'age_months': 3, 'weight_g': 450,
                                       'photo': photo, 'client_id': '6f1c2a9e-0b7d-4c1e-9a52-3d8e7f4b1c20'})
call('cuyo-create-repetido', 'POST', '/cuyos', {'name': 'Copito', 'sex': 'macho', 'age_months': 3, 'weight_g': 450,
                                                'client_id': '6f1c2a9e-0b7d-4c1e-9a52-3d8e7f4b1c20'})
call('cuyo-400', 'POST', '/cuyos', {'name': '', 'sex': 'otro', 'age_months': 200, 'weight_g': 10})
call('cuyo-update', 'PUT', '/cuyos/3', {'name': 'Copito', 'sex': 'macho', 'age_months': 4, 'weight_g': 520})
call('eval-create', 'POST', '/evaluations', {'cuyo_id': 3, 'items': [{'food_id': 1, 'quantity': 3}, {'food_id': 2, 'quantity': 1},
                                                                       {'food_id': 3, 'quantity': 2}, {'food_id': 4, 'quantity': 2},
                                                                       {'food_id': 10, 'quantity': 1}],
                                             'client_id': 'b3e1d7c4-5a2f-4e8b-9c61-0f2a7d9e4b13'})
call('eval-400', 'POST', '/evaluations', {'cuyo_id': 3, 'items': []})
call('eval-list', 'GET', '/evaluations')
call('cuyo-evals', 'GET', '/cuyos/3/evaluations')
s, d = call('eval-get', 'GET', '/evaluations/1')
call('eval-delete', 'DELETE', '/evaluations/1')
call('cuyo-delete', 'DELETE', '/cuyos/3')
call('metodo-405', 'PATCH', '/cuyos/1')
call('ruta-404', 'GET', '/no-existe')
call('logout', 'POST', '/auth/logout')

# Acortar las fotos (data URL) para que el documento sea legible
def shorten(obj):
    if isinstance(obj, dict):
        return {k: (v[:48] + '…' if k == 'photo' and isinstance(v, str) else shorten(v)) for k, v in obj.items()}
    if isinstance(obj, list):
        return [shorten(x) for x in obj]
    return obj

json.dump(shorten(results), open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
for r in results:
    print(f"{r['status']}  {r['method']:6} {r['path']:28} {r['name']}")
