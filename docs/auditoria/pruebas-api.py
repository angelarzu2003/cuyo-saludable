"""
Auditoría de la API: casos con resultado ESPERADO (cada uno pasa o falla).

Cubre seguridad (tokens, contraseñas, acceso a datos de otro usuario, inyección SQL),
validación de entradas (tipos inesperados, fotos), idempotencia de la sincronización,
cascadas al eliminar y rutas.

Uso:
  1) Base de prueba:  python pruebas-api.py --preparar   (crea cuyo_app_test y un segundo usuario)
  2) Servidor:        CUYO_DB_NAME=cuyo_app_test php -S 127.0.0.1:8099 docs/auditoria/router-pruebas.php
  3) Pruebas:         API_URL=http://127.0.0.1:8099/proyecto/api python pruebas-api.py resultado.json
NUNCA contra la base real: crea y borra datos.
"""
import base64
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request

API = os.environ.get('API_URL', 'http://127.0.0.1:8099/proyecto/api')
MYSQL = os.environ.get('MYSQL', 'C:/xampp/mysql/bin/mysql.exe')
DB = 'cuyo_app_test'
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def sql(query, db=DB):
    out = subprocess.run([MYSQL, '-uroot', '--default-character-set=utf8mb4', '-N', '-B', db, '-e', query],
                         capture_output=True, text=True, encoding='utf-8', check=True)
    return out.stdout.strip()


if len(sys.argv) > 1 and sys.argv[1] == '--preparar':
    script = open(os.path.join(ROOT, 'sql', 'cuyo_app.sql'), encoding='utf-8').read().replace('`cuyo_app`', f'`{DB}`')
    subprocess.run([MYSQL, '-uroot', '--default-character-set=utf8mb4'], input=script, text=True, encoding='utf-8', check=True)
    # Segundo usuario para probar que nadie ve los datos de otro
    hashed = subprocess.run(['php', '-r', "echo password_hash('otra123', PASSWORD_DEFAULT);"], capture_output=True, text=True, check=True).stdout
    sql(f"INSERT INTO users (name, email, password, status) VALUES ('Otra persona', 'otra@correo.com', '{hashed}', 1)")
    print(f'Base {DB} lista:', sql('SELECT GROUP_CONCAT(email) FROM users'))
    # --historial: Pelusa con 4 evaluaciones previas (la demo de la v2.0 dibuja su gráfica de puntajes).
    # Se crean por la API (que ya debe estar encendida), como lo haría la app.
    if '--historial' in sys.argv:
        def post(path, body, token=None):
            headers = {'Content-Type': 'application/json', **({'Authorization': 'Bearer ' + token} if token else {})}
            req = urllib.request.Request(API + path, method='POST', data=json.dumps(body).encode(), headers=headers)
            with urllib.request.urlopen(req) as r:
                return json.loads(r.read())
        token = post('/auth/login', {'email': 'demo@correo.com', 'password': '123456'})['token']
        pelusa = int(sql("SELECT id FROM cuyos WHERE name = 'Pelusa'"))
        for items in ([[1, 1]], [[1, 2], [3, 1]], [[1, 3], [4, 1], [6, 1]], [[1, 3], [2, 1], [4, 2], [7, 1]]):
            post('/evaluations', {'cuyo_id': pelusa, 'items': [{'food_id': f, 'quantity': q} for f, q in items]}, token)
        print('Historial de Pelusa:', sql(f'SELECT GROUP_CONCAT(score ORDER BY id) FROM evaluations WHERE cuyo_id = {pelusa}'))
    sys.exit(0)

OUT = sys.argv[1] if len(sys.argv) > 1 else 'resultado-pruebas-api.json'
results = []


def call(method, path, body=None, token=None, raw=None):
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    data = raw if raw is not None else (json.dumps(body, ensure_ascii=False).encode() if body is not None else None)
    req = urllib.request.Request(API + path, method=method, data=data, headers=headers)
    try:
        with urllib.request.urlopen(req) as r:
            status, text = r.status, r.read().decode()
    except urllib.error.HTTPError as e:
        status, text = e.code, e.read().decode()
    try:
        payload = json.loads(text) if text else None
    except json.JSONDecodeError:
        payload = {'_no_json': text[:200]}
    return status, payload


def check(area, case, expected, status, ok=True, detail=''):
    passed = status == expected and ok
    results.append({'area': area, 'caso': case, 'esperado': expected, 'obtenido': status, 'resultado': 'PASA' if passed else 'FALLA', 'detalle': detail})
    print(f"{'PASA ' if passed else 'FALLA'} [{area}] {case} -> esperado {expected}, obtenido {status} {detail}")


def message(payload):
    return (payload or {}).get('message', '') if isinstance(payload, dict) else ''


# ---------------- Sesión y tokens ----------------
s, d = call('GET', '/health')
check('Servicio', 'GET /health sin token responde y la base está bien', 200, s, (d or {}).get('database') == 'ok', f"versión {(d or {}).get('version')}")
s, d = call('POST', '/auth/login', {'email': 'demo@correo.com', 'password': 'incorrecta'})
check('Seguridad', 'Login con contraseña incorrecta', 401, s, detail=message(d))
s, d = call('POST', '/auth/login', {'email': 'demo@correo.com', 'password': ' 123456 '})
check('Seguridad', 'Login con la contraseña correcta rodeada de espacios (no es la contraseña)', 401, s, detail=message(d))
s, d = call('POST', '/auth/login', {'email': ['demo@correo.com'], 'password': '123456'})
check('Validación', 'Login con email de tipo arreglo (no texto)', 400, s, detail=message(d) or str(d)[:80])
s, d = call('POST', '/auth/login', {'email': 'demo@correo.com'})
check('Validación', 'Login sin contraseña', 400, s, detail=message(d))
s, d = call('POST', '/auth/login', raw=b'{esto no es json')
check('Validación', 'Cuerpo que no es JSON', 400, s, detail=message(d))

sql("INSERT INTO user_tokens (user_id, token, expires_at) VALUES (1, REPEAT('a', 64), NOW() - INTERVAL 1 DAY)")
s, d = call('GET', '/cuyos', token='a' * 64)
check('Seguridad', 'Token vencido', 401, s, detail=message(d))
s, d = call('POST', '/auth/login', {'email': 'demo@correo.com', 'password': '123456'})
token = (d or {}).get('token', '')
check('Seguridad', 'Login correcto devuelve un token aleatorio de 64 caracteres hex', 200, s, bool(re.fullmatch(r'[0-9a-f]{64}', token)))
expired_left = int(sql('SELECT COUNT(*) FROM user_tokens WHERE expires_at <= NOW()'))
check('Mantenimiento', 'Al iniciar sesión se borran los tokens vencidos', 0, expired_left, detail=f'{expired_left} vencidos en la tabla')
s, d = call('GET', '/cuyos')
check('Seguridad', 'GET /cuyos sin token', 401, s)
s, d = call('GET', '/cuyos', token='x' * 64)
check('Seguridad', 'GET /cuyos con un token inventado', 401, s)
s, d = call('POST', '/auth/login', {'email': 'otra@correo.com', 'password': 'otra123'})
token_otra = (d or {}).get('token', '')

# ---------------- Cuyos ----------------
s, d = call('POST', '/cuyos', {'name': 'Auditoría', 'sex': 'hembra', 'age_months': 6, 'weight_g': 700}, token)
cuyo_id = ((d or {}).get('cuyo') or {}).get('id')
check('Cuyos', 'Crear un cuyo válido', 201, s, bool(cuyo_id))
s, d = call('GET', f'/cuyos/{cuyo_id}', token=token)
check('Rutas', 'GET /cuyos/{id} devuelve ESE cuyo (no la lista)', 200, s, ((d or {}).get('cuyo') or {}).get('id') == cuyo_id,
      'devolvió la lista completa' if d and 'cuyos' in d else '')
s, d = call('PUT', f'/cuyos/{cuyo_id}', {'name': 'Auditoría 2', 'sex': 'hembra', 'age_months': 7, 'weight_g': 720}, token)
check('Cuyos', 'Editar el cuyo (PUT /cuyos/{id})', 200, s, ((d or {}).get('cuyo') or {}).get('name') == 'Auditoría 2', message(d))
s, d = call('PUT', '/cuyos/999999', {'name': 'X', 'sex': 'macho', 'age_months': 1, 'weight_g': 100}, token)
check('Cuyos', 'Editar un cuyo que no existe', 404, s, detail=message(d))
s, d = call('POST', '/cuyos', {'name': ['a'], 'sex': 'macho', 'age_months': 1, 'weight_g': 100}, token)
check('Validación', 'Crear con nombre de tipo arreglo (no texto)', 400, s, detail=message(d) or str(d)[:80])
s, d = call('POST', '/cuyos', {'name': '', 'sex': 'otro', 'age_months': 500, 'weight_g': 1}, token)
check('Validación', 'Crear con todos los campos inválidos (informa todos los errores)', 400, s, message(d).count('.') >= 3, message(d))
evil = "Bob'); DROP TABLE cuyos;--"
s, d = call('POST', '/cuyos', {'name': evil, 'sex': 'macho', 'age_months': 3, 'weight_g': 400}, token)
evil_id = ((d or {}).get('cuyo') or {}).get('id')
s2, d2 = call('GET', '/cuyos', token=token)
check('Seguridad', 'Inyección SQL en el nombre: se guarda como texto y la tabla sigue intacta', 201, s,
      s2 == 200 and any(c['name'] == evil for c in (d2 or {}).get('cuyos', [])))
s, d = call('POST', '/cuyos', {'name': 'Foto falsa', 'sex': 'macho', 'age_months': 3, 'weight_g': 400,
                               'photo': 'data:image/png;base64,' + base64.b64encode(b'esto no es una imagen').decode()}, token)
check('Validación', 'Foto que dice ser PNG pero no es una imagen', 400, s, detail=message(d))
s, d = call('POST', '/cuyos', {'name': 'Foto grande', 'sex': 'macho', 'age_months': 3, 'weight_g': 400,
                               'photo': 'data:image/jpeg;base64,' + base64.b64encode(b'\xff' * 600_000).decode()}, token)
check('Validación', 'Foto de más de 512 KB', 400, s, detail=message(d))
body = {'name': 'Offline', 'sex': 'macho', 'age_months': 2, 'weight_g': 300, 'client_id': 'a1b2c3d4-0000-4000-8000-000000000001'}
s1, d1 = call('POST', '/cuyos', body, token)
s2, d2 = call('POST', '/cuyos', body, token)
same = ((d1 or {}).get('cuyo') or {}).get('id') == ((d2 or {}).get('cuyo') or {}).get('id')
check('Sincronización', 'Reenviar un cuyo con el mismo client_id no lo duplica', 200, s2, s1 == 201 and same)
s, d = call('POST', '/cuyos', {**body, 'client_id': "x'; DROP"}, token)
check('Validación', 'client_id con formato inválido', 400, s, detail=message(d))

# ---------------- Aislamiento entre usuarios ----------------
s, d = call('GET', f'/cuyos/{cuyo_id}', token=token_otra)
check('Seguridad', 'Otro usuario no puede ver mi cuyo', 404, s)
s, d = call('DELETE', f'/cuyos/{cuyo_id}', token=token_otra)
still = call('GET', f'/cuyos/{cuyo_id}', token=token)[0] == 200
check('Seguridad', 'Otro usuario no puede borrar mi cuyo', 404, s, still)
s, d = call('GET', '/cuyos', token=token_otra)
check('Seguridad', 'La lista del otro usuario no incluye mis cuyos', 200, s, len((d or {}).get('cuyos', [])) == 0)

# ---------------- Evaluaciones ----------------
s, d = call('POST', '/evaluations', {'cuyo_id': cuyo_id, 'items': [{'food_id': 1, 'quantity': 2}, {'food_id': 4, 'quantity': 1}]}, token)
ev = (d or {}).get('evaluation') or {}
check('Evaluaciones', 'Evaluar una dieta válida (puntaje, nivel y recomendaciones)', 201, s,
      isinstance(ev.get('score'), int) and bool(ev.get('level')) and len(ev.get('feedback', [])) > 0, f"puntaje {ev.get('score')}, nivel {ev.get('level')}")
s, d = call('POST', '/evaluations', {'cuyo_id': cuyo_id, 'items': []}, token)
check('Validación', 'Evaluar sin alimentos', 400, s, detail=message(d))
s, d = call('POST', '/evaluations', {'cuyo_id': cuyo_id, 'items': [{'food_id': 99999, 'quantity': 1}]}, token)
check('Validación', 'Evaluar con un alimento que no existe', 400, s, detail=message(d))
s, d = call('POST', '/evaluations', {'cuyo_id': cuyo_id, 'items': [{'food_id': 1, 'quantity': 0}]}, token)
check('Validación', 'Evaluar con cantidad 0', 400, s, detail=message(d))
s, d = call('POST', '/evaluations', {'cuyo_id': cuyo_id, 'items': [{'food_id': 1, 'quantity': 1}]}, token_otra)
check('Seguridad', 'Otro usuario no puede evaluar mi cuyo', 404, s, detail=message(d))
s, d = call('GET', f'/evaluations/{ev.get("id")}', token=token)
check('Evaluaciones', 'Detalle de la evaluación (GET /evaluations/{id})', 200, s, ((d or {}).get('evaluation') or {}).get('id') == ev.get('id'))
# Otro cuyo con su propia evaluación: el historial de cada uno NO debe mezclarlas
call('POST', '/evaluations', {'cuyo_id': evil_id, 'items': [{'food_id': 2, 'quantity': 1}]}, token)
s, d = call('GET', f'/cuyos/{cuyo_id}/evaluations', token=token)
check('Rutas', 'Historial de un cuyo (GET /cuyos/{id}/evaluations) solo trae sus evaluaciones', 200, s,
      bool(d and d.get('evaluations')) and all(e['cuyo_id'] == cuyo_id for e in d['evaluations']),
      f"{len((d or {}).get('evaluations', []))} evaluaciones, de los cuyos {sorted({e['cuyo_id'] for e in (d or {}).get('evaluations', [])})}")
s, d = call('DELETE', f'/evaluations/{ev.get("id")}', token=token)
s2, _ = call('GET', f'/evaluations/{ev.get("id")}', token=token)
check('Evaluaciones', 'Eliminar una evaluación (después ya no existe)', 200, s, s2 == 404)
call('POST', '/evaluations', {'cuyo_id': cuyo_id, 'items': [{'food_id': 1, 'quantity': 1}]}, token)
s, d = call('DELETE', f'/cuyos/{cuyo_id}', token=token)
orphans = int(sql(f'SELECT COUNT(*) FROM evaluations WHERE cuyo_id = {int(cuyo_id or 0)}'))
check('Cuyos', 'Eliminar un cuyo borra también sus evaluaciones (cascada)', 200, s, orphans == 0, f'{orphans} evaluaciones huérfanas')

# ---------------- Rutas y métodos ----------------
s, d = call('PATCH', '/cuyos', {}, token)
check('Rutas', 'Método no permitido (PATCH /cuyos)', 405, s, detail=message(d))
s, d = call('GET', '/no-existe', token=token)
check('Rutas', 'Ruta inexistente responde 404 en JSON', 404, s, isinstance(d, dict) and 'message' in d)
s, d = call('POST', '/cuyos/1/evaluations', {}, token)
check('Rutas', 'El historial de un cuyo es solo de lectura (POST no existe)', 404, s)

# ---------------- Cierre de sesión ----------------
s, d = call('POST', '/auth/logout', token=token)
s2, _ = call('GET', '/cuyos', token=token)
check('Seguridad', 'Cerrar sesión invalida el token', 200, s, s2 == 401, f'después: {s2}')

# ---------------- Esquema de la base ----------------
# Se simula una base de una versión anterior (sin la columna cuyos.client_id) y se restaura
sql('ALTER TABLE cuyos CHANGE client_id client_id_tmp CHAR(36) NULL')
try:
    s, d = call('GET', '/health')
    check('Servicio', '/health detecta una base de datos de una versión anterior', 503, s, 'sql/cuyo_app.sql' in message(d), message(d))
finally:
    sql('ALTER TABLE cuyos CHANGE client_id_tmp client_id CHAR(36) NULL')
s, d = call('GET', '/health')
check('Servicio', '/health vuelve a responder bien con el esquema correcto', 200, s, (d or {}).get('version') == '3.0.0', f"versión {(d or {}).get('version')}")

passed = sum(r['resultado'] == 'PASA' for r in results)
print(f'\n{passed} de {len(results)} casos pasan')
json.dump(results, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
