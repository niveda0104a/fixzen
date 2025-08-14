import os
import math
import json
import random
import sqlite3
from datetime import datetime, timedelta
from pathlib import Path

from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from werkzeug.security import generate_password_hash, check_password_hash
import jwt
import smtplib
from email.message import EmailMessage


# ---- Configuration ----
BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
DB_PATH = BASE_DIR / 'fixzen.db'

PORT = int(os.getenv('PORT', '4000'))
JWT_SECRET = os.getenv('JWT_SECRET', 'dev_fixzen_secret_change_me')
LOG_OTP = os.getenv('LOG_OTP', 'false').lower() == 'true'

SMTP_HOST = os.getenv('SMTP_HOST')
SMTP_PORT = int(os.getenv('SMTP_PORT', '587')) if os.getenv('SMTP_PORT') else None
SMTP_SECURE = os.getenv('SMTP_SECURE', 'false').lower() == 'true'
SMTP_USER = os.getenv('SMTP_USER')
SMTP_PASS = os.getenv('SMTP_PASS')
MAIL_FROM = os.getenv('MAIL_FROM') or SMTP_USER or 'no-reply@fixzen.local'


def create_app() -> Flask:
    app = Flask(
        __name__,
        static_folder=str(PROJECT_ROOT),  # Serve the whole project root
        static_url_path='/'
    )
    CORS(app)

    # Ensure database exists
    initialize_database()

    # ---- Routes ----
    @app.get('/api/health')
    def health():
        return jsonify(ok=True)

    # Auth: Signup (send OTP)
    @app.post('/api/auth/signup')
    def signup():
        data = request.get_json(force=True, silent=True) or {}
        name = (data.get('name') or '').strip()
        email = (data.get('email') or '').strip().lower()
        contact = (data.get('contact') or '').strip()
        password = data.get('password') or ''
        if not name or not email or not contact or not password:
            return jsonify(ok=False, error='Missing required fields'), 400

        with db_conn() as conn:
            if get_user_by_email(conn, email):
                return jsonify(ok=False, error='User already exists'), 409

            password_hash = generate_password_hash(password)
            otp = generate_otp()
            otp_expires_at = int((datetime.utcnow() + timedelta(minutes=10)).timestamp() * 1000)
            create_user(conn, {
                'name': name,
                'email': email,
                'contact': contact,
                'password_hash': password_hash,
                'otp': otp,
                'otp_expires_at': otp_expires_at,
            })

        try:
            sent = send_otp_email(email, otp)
            if sent:
                if LOG_OTP:
                    print(f"[FixZen] OTP for {email}: {otp}")
                return jsonify(ok=True, message='OTP sent to email'), 201
        except Exception as e:  # noqa: BLE001
            print('Failed to send email. Falling back to console log.', e)

        print(f"[FixZen] OTP for {email}: {otp}")
        return jsonify(ok=True, message='OTP sent (dev: logged to server)'), 201

    # Auth: Verify OTP
    @app.post('/api/auth/verify-otp')
    def verify_otp():
        data = request.get_json(force=True, silent=True) or {}
        email = (data.get('email') or '').strip().lower()
        otp = (data.get('otp') or '').strip()
        if not email or not otp:
            return jsonify(ok=False, error='Missing email or OTP'), 400
        with db_conn() as conn:
            user = get_user_by_email(conn, email)
            if not user:
                return jsonify(ok=False, error='User not found'), 404
            now_ms = int(datetime.utcnow().timestamp() * 1000)
            if user['is_verified']:
                return jsonify(ok=True, message='Already verified')
            if user['otp'] != otp or now_ms > (user['otp_expires_at'] or 0):
                return jsonify(ok=False, error='Invalid or expired OTP'), 400
            verify_user(conn, email)
        return jsonify(ok=True, message='Account verified')

    # Auth: Resend OTP
    @app.post('/api/auth/resend-otp')
    def resend_otp():
        data = request.get_json(force=True, silent=True) or {}
        email = (data.get('email') or '').strip().lower()
        if not email:
            return jsonify(ok=False, error='Missing email'), 400
        otp = generate_otp()
        with db_conn() as conn:
            user = get_user_by_email(conn, email)
            if not user:
                return jsonify(ok=False, error='User not found'), 404
            set_user_otp(conn, email, otp, int((datetime.utcnow() + timedelta(minutes=10)).timestamp() * 1000))
        try:
            sent = send_otp_email(email, otp)
            if sent:
                if LOG_OTP:
                    print(f"[FixZen] OTP (resend) for {email}: {otp}")
                return jsonify(ok=True, message='OTP resent to email')
        except Exception as e:  # noqa: BLE001
            print('Failed to resend email. Falling back to console log.', e)
        print(f"[FixZen] OTP (resend) for {email}: {otp}")
        return jsonify(ok=True, message='OTP resent (dev: logged to server)')

    # Auth: Login
    @app.post('/api/auth/login')
    def login():
        data = request.get_json(force=True, silent=True) or {}
        email = (data.get('email') or '').strip().lower()
        password = data.get('password') or ''
        if not email or not password:
            return jsonify(ok=False, error='Missing credentials'), 400
        with db_conn() as conn:
            user = get_user_by_email(conn, email)
            if not user:
                return jsonify(ok=False, error='User not found'), 404
            if not check_password_hash(user['password_hash'], password):
                return jsonify(ok=False, error='Invalid credentials'), 401
            if not user['is_verified']:
                return jsonify(ok=False, error='Account not verified'), 403
            token = jwt.encode({'sub': user['id'], 'email': user['email']}, JWT_SECRET, algorithm='HS256')
        return jsonify(ok=True, token=token, user={'id': user['id'], 'name': user['name'], 'email': user['email'], 'contact': user['contact']})

    # Analyze (simulated)
    @app.post('/api/analyze')
    def analyze():
        if 'image' not in request.files:
            return jsonify(ok=False, error='Image is required'), 400
        file = request.files['image']
        result = {
            'isCrack': True,
            'lengthMm': round(random.random() * 200 + 20, 1),
            'widthMm': round(random.random() * 10 + 0.5, 2),
            'latitude': sanitize_number(request.form.get('latitude')),
            'longitude': sanitize_number(request.form.get('longitude')),
            'timestamp': datetime.utcnow().isoformat(),
            'image': {
                'originalname': file.filename,
                'mimetype': file.mimetype,
                'size': file.content_length or 0,
            },
        }
        return jsonify(ok=True, result=result), 201

    # Post a detection record for a specific crack
    @app.post('/api/cracks/<crack_id>/detections')
    def post_detection(crack_id: str):
        image = request.files.get('image')
        latitude = sanitize_number(request.form.get('latitude'))
        longitude = sanitize_number(request.form.get('longitude'))
        length_mm = sanitize_number(request.form.get('lengthMm')) or round(random.random() * 200 + 20, 1)
        width_mm = sanitize_number(request.form.get('widthMm')) or round(random.random() * 10 + 0.5, 2)
        record = {
            'crack_id': crack_id,
            'ts': datetime.utcnow().isoformat(),
            'latitude': latitude,
            'longitude': longitude,
            'length_mm': length_mm,
            'width_mm': width_mm,
            'image_name': image.filename if image else None,
            'image_mime': image.mimetype if image else None,
            'image_size': (image.content_length or 0) if image else None,
        }
        with db_conn() as conn:
            detection_id = insert_detection(conn, record)
        rec = {**{
            'id': detection_id,
            'crackId': crack_id,
            'ts': record['ts'],
            'latitude': latitude,
            'longitude': longitude,
            'lengthMm': length_mm,
            'widthMm': width_mm,
        }, 'image': (
            {'originalname': record['image_name'], 'mimetype': record['image_mime'], 'size': record['image_size']} if record['image_name'] else None
        )}
        return jsonify(ok=True, record=rec), 201

    # Get detection records for a crack
    @app.get('/api/cracks/<crack_id>/detections')
    def get_detections(crack_id: str):
        with db_conn() as conn:
            rows = list_detections(conn, crack_id)
        return jsonify(ok=True, crackId=crack_id, detections=rows)

    # Get or synthesize daily data for a crack
    @app.get('/api/cracks/<crack_id>/daily')
    def get_daily(crack_id: str):
        days = int(request.args.get('days', '12'))
        with db_conn() as conn:
            data = get_daily_series(conn, crack_id)
            if not data:
                series = generate_daily_series(days)
                upsert_daily_series(conn, crack_id, series)
                data = get_daily_series(conn, crack_id)
        return jsonify(ok=True, crackId=crack_id, data=data)

    # Simple prediction endpoint (linear fit over healedPercent trend)
    @app.post('/api/cracks/<crack_id>/predict')
    def predict(crack_id: str):  # noqa: ARG001
        payload = request.get_json(force=True, silent=True) or {}
        series = payload.get('series') or []
        if not isinstance(series, list) or len(series) < 2:
            return jsonify(ok=True, days=None)
        xs = list(range(len(series)))
        ys = [float(p.get('healedPercent') or 0) for p in series]
        n = len(xs)
        sum_x = sum(xs)
        sum_y = sum(ys)
        sum_xy = sum([x * ys[i] for i, x in enumerate(xs)])
        sum_xx = sum([x * x for x in xs])
        denom = n * sum_xx - sum_x * sum_x or 1
        slope = (n * sum_xy - sum_x * sum_y) / denom
        intercept = (sum_y - slope * sum_x) / n
        if slope <= 0:
            return jsonify(ok=True, days=None)
        t = (100 - intercept) / slope
        remaining = max(0, math.ceil(t - (n - 1)))
        return jsonify(ok=True, days=remaining, slope=slope, intercept=intercept)

    # Sample notifications
    @app.get('/api/notifications')
    def notifications():
        now = datetime.utcnow()
        items = [
            {'id': nanoid(6), 'type': 'critical', 'title': 'Critical Alert', 'message': 'Crack C-140 requires immediate attention', 'time': (now - timedelta(minutes=5)).isoformat()},
            {'id': nanoid(6), 'type': 'info', 'title': 'System Update', 'message': 'Healing efficiency improved by 15%', 'time': (now - timedelta(hours=1)).isoformat()},
            {'id': nanoid(6), 'type': 'success', 'title': 'Maintenance Complete', 'message': 'Sector B maintenance finished', 'time': (now - timedelta(hours=3)).isoformat()},
        ]
        return jsonify(ok=True, items=items)

    # Serve index.html at root
    @app.get('/')
    def index():
        return send_from_directory(str(PROJECT_ROOT), 'index.html')

    return app


# ---- Utilities & DB layer ----
def nanoid(size: int = 10) -> str:
    alphabet = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
    return ''.join(random.choice(alphabet) for _ in range(size))


def sanitize_number(v):
    if v is None or v == '':
        return None
    try:
        return float(v)
    except Exception:  # noqa: BLE001
        return None


def generate_otp() -> str:
    return str(random.randint(100000, 999999))


def db_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def initialize_database():
    with db_conn() as conn:
        conn.executescript(
            '''
            CREATE TABLE IF NOT EXISTS users (
              id TEXT PRIMARY KEY,
              name TEXT NOT NULL,
              email TEXT NOT NULL UNIQUE,
              contact TEXT NOT NULL,
              password_hash TEXT NOT NULL,
              is_verified INTEGER NOT NULL DEFAULT 0,
              otp TEXT,
              otp_expires_at INTEGER,
              created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS crack_detections (
              id TEXT PRIMARY KEY,
              crack_id TEXT NOT NULL,
              ts TEXT NOT NULL,
              latitude REAL,
              longitude REAL,
              length_mm REAL,
              width_mm REAL,
              image_name TEXT,
              image_mime TEXT,
              image_size INTEGER
            );

            CREATE TABLE IF NOT EXISTS crack_daily (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              crack_id TEXT NOT NULL,
              date TEXT NOT NULL,
              healed_percent REAL NOT NULL,
              water_liters REAL NOT NULL,
              UNIQUE(crack_id, date)
            );
            '''
        )


def create_user(conn, u):
    stmt = '''INSERT INTO users (id, name, email, contact, password_hash, is_verified, otp, otp_expires_at, created_at)
              VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)'''
    uid = nanoid(10)
    created_at = datetime.utcnow().isoformat()
    conn.execute(stmt, (uid, u['name'], u['email'], u['contact'], u['password_hash'], u['otp'], u['otp_expires_at'], created_at))
    conn.commit()
    return uid


def get_user_by_email(conn, email):
    cur = conn.execute('SELECT * FROM users WHERE email = ? LIMIT 1', (email,))
    row = cur.fetchone()
    return row


def set_user_otp(conn, email, otp, otp_expires_at):
    conn.execute('UPDATE users SET otp = ?, otp_expires_at = ? WHERE email = ?', (otp, otp_expires_at, email))
    conn.commit()


def verify_user(conn, email):
    conn.execute('UPDATE users SET is_verified = 1, otp = NULL, otp_expires_at = NULL WHERE email = ?', (email,))
    conn.commit()


def insert_detection(conn, rec):
    did = nanoid(8)
    conn.execute(
        '''INSERT INTO crack_detections (id, crack_id, ts, latitude, longitude, length_mm, width_mm, image_name, image_mime, image_size)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)''',
        (did, rec['crack_id'], rec['ts'], rec['latitude'], rec['longitude'], rec['length_mm'], rec['width_mm'], rec['image_name'], rec['image_mime'], rec['image_size'])
    )
    conn.commit()
    return did


def list_detections(conn, crack_id):
    rows = conn.execute('SELECT * FROM crack_detections WHERE crack_id = ? ORDER BY ts DESC', (crack_id,)).fetchall()
    out = []
    for r in rows:
        out.append({
            'id': r['id'],
            'ts': r['ts'],
            'latitude': r['latitude'],
            'longitude': r['longitude'],
            'lengthMm': r['length_mm'],
            'widthMm': r['width_mm'],
            'image': ({'originalname': r['image_name'], 'mimetype': r['image_mime'], 'size': r['image_size']} if r['image_name'] else None),
        })
    return out


def upsert_daily_series(conn, crack_id, series):
    for p in series:
        try:
            conn.execute(
                'INSERT OR IGNORE INTO crack_daily (crack_id, date, healed_percent, water_liters) VALUES (?, ?, ?, ?)',
                (crack_id, p['date'], p['healedPercent'], p['waterLiters'])
            )
        except Exception:  # noqa: BLE001
            pass
    conn.commit()


def get_daily_series(conn, crack_id):
    rows = conn.execute('SELECT date, healed_percent as healedPercent, water_liters as waterLiters FROM crack_daily WHERE crack_id = ? ORDER BY date ASC', (crack_id,)).fetchall()
    return [dict(r) for r in rows]


def generate_daily_series(days=12):
    series = []
    healed = 0.0
    for i in range(days - 1, -1, -1):
        poured = round(random.random() * 3 + 1, 2)
        increment = round(random.random() * 8 + 2, 1)
        healed = min(100.0, round(healed + increment, 1))
        d = datetime.utcnow() - timedelta(days=i)
        series.append({
            'date': d.strftime('%Y-%m-%d'),
            'healedPercent': healed,
            'waterLiters': poured,
        })
    return series


def send_otp_email(to_email: str, otp: str) -> bool:
    if not SMTP_HOST or not SMTP_USER or not SMTP_PASS:
        return False
    msg = EmailMessage()
    msg['From'] = MAIL_FROM
    msg['To'] = to_email
    msg['Subject'] = 'Your FixZen OTP Code'
    msg.set_content(f'Your verification code is {otp}. It expires in 10 minutes.')
    msg.add_alternative(f'<p>Your verification code is <b>{otp}</b>. It expires in 10 minutes.</p>', subtype='html')

    if SMTP_SECURE:
        # SSL
        with smtplib.SMTP_SSL(SMTP_HOST, SMTP_PORT or 465) as s:
            s.login(SMTP_USER, SMTP_PASS)
            s.send_message(msg)
            return True
    else:
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT or 587) as s:
            s.starttls()
            s.login(SMTP_USER, SMTP_PASS)
            s.send_message(msg)
            return True


if __name__ == '__main__':
    app = create_app()
    # Avoid reloader to keep single process behavior similar to Node server
    app.run(host='0.0.0.0', port=PORT, debug=False)



