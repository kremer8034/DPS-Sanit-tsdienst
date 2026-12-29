<?php
// Übungsserver für die Live-Gruppenübung.
//
// Der Server führt nur Protokoll: Er nimmt Ereignisse an, nummeriert sie und
// stempelt sie mit der Übungszeit. Den Zustand der Patienten berechnet jedes
// Gerät selbst aus Konfiguration + Protokoll (js/engine.js) – alle kommen auf
// dasselbe Ergebnis.
//
// Damit nicht zwei Personen gleichzeitig das letzte Tourniquet nehmen, schickt
// jedes Gerät mit, welchen Stand es kennt (after). Ist inzwischen etwas passiert,
// lehnt der Server ab (409) und liefert die neuen Ereignisse; das Gerät prüft
// erneut und versucht es noch einmal.
//
// Daten liegen in SQLite im Ordner dps-data außerhalb des Webverzeichnisses
// (Umgebungsvariable DPS_DATA überschreibt den Ort). Übungen werden nach
// RETENTION_DAYS gelöscht.
declare(strict_types=1);

const RETENTION_DAYS = 30;
const MAX_EVENTS = 5000;
const MAX_PEOPLE = 80;
const PLAYER_TYPES = ['m', 'stop', 'ils'];
const TRAINER_TYPES = ['msg', 'patient', 'unit', 'set', 'note', 'beam', 'stop', 'assign'];
const ANYTIME = ['note', 'beam', 'assign']; // auch vor Beginn und nach dem Ende

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function out(array $d, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
function fail(string $msg, int $status = 400): never
{
    out(['error' => $msg], $status);
}
function nowMs(): int
{
    return (int) floor(microtime(true) * 1000);
}

function dataDir(): string
{
    $env = getenv('DPS_DATA');
    if ($env) return $env;
    // .../domains/<domain>/public_html/dps/api → Heimatverzeichnis
    for ($d = __DIR__; $d !== dirname($d); $d = dirname($d)) {
        if (basename($d) === 'domains') return dirname($d) . '/dps-data';
    }
    return dirname(__DIR__, 2) . '/dps-data';
}

function db(): PDO
{
    static $db = null;
    if ($db) return $db;
    $dir = dataDir();
    if (!is_dir($dir) && !@mkdir($dir, 0700, true)) fail('Datenspeicher nicht verfügbar', 500);
    $file = "$dir/dps.sqlite";
    $new = !is_file($file);
    $db = new PDO("sqlite:$file", null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_TIMEOUT => 5]);
    if ($new) {
        $db->exec('PRAGMA journal_mode=WAL');
        $db->exec('CREATE TABLE IF NOT EXISTS ex(code TEXT PRIMARY KEY, cfg TEXT NOT NULL, tok TEXT NOT NULL, start INTEGER, paused_at INTEGER, paused_ms INTEGER NOT NULL DEFAULT 0, ended REAL, seq INTEGER NOT NULL DEFAULT 0, cv INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL)');
        $db->exec('CREATE TABLE IF NOT EXISTS ev(code TEXT, seq INTEGER, t REAL, body TEXT NOT NULL, PRIMARY KEY(code, seq)) WITHOUT ROWID');
        $db->exec('CREATE TABLE IF NOT EXISTS person(code TEXT, pid TEXT, tok TEXT NOT NULL, PRIMARY KEY(code, pid)) WITHOUT ROWID');
        $db->exec('CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT)');
        $db->exec('CREATE TABLE IF NOT EXISTS fails(ip TEXT, at INTEGER)');
    }
    return $db;
}
function q(string $sql, array $a = []): PDOStatement
{
    $st = db()->prepare($sql);
    $st->execute($a);
    return $st;
}
// Schreibende Abläufe nacheinander, damit Prüfung und Eintrag zusammengehören.
function tx(callable $f): array
{
    db()->exec('BEGIN IMMEDIATE');
    try {
        $r = $f();
        db()->exec('COMMIT');
        return $r;
    } catch (Throwable $e) {
        db()->exec('ROLLBACK');
        throw $e;
    }
}
class Stop extends Exception
{
    public function __construct(public array $data, public int $status)
    {
        parent::__construct('');
    }
}

// ───────────── Leitungscode ─────────────
// Beim ersten Start liest der Server den Code aus dps-data/leitungscode.txt,
// speichert nur den Hash und löscht die Datei.

function pinHash(): ?string
{
    $f = dataDir() . '/leitungscode.txt';
    if (is_file($f)) {
        $pin = trim((string) file_get_contents($f));
        if ($pin !== '') q("INSERT OR REPLACE INTO meta(k, v) VALUES('pin', ?)", [password_hash($pin, PASSWORD_DEFAULT)]);
        @unlink($f);
    }
    return q("SELECT v FROM meta WHERE k = 'pin'")->fetchColumn() ?: null;
}
function needPin(mixed $pin): void
{
    $ip = hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . date('Y-m-d'));
    $since = time() - 600;
    q('DELETE FROM fails WHERE at < ?', [$since]);
    if ((int) q('SELECT count(*) FROM fails WHERE ip = ?', [$ip])->fetchColumn() >= 10) fail('Zu viele Fehlversuche. Bitte in 10 Minuten erneut versuchen.', 429);
    $hash = pinHash();
    if (!$hash) fail('Der Leitungscode ist auf dem Server noch nicht eingerichtet.', 503);
    if (!is_string($pin) || !password_verify(trim($pin), $hash)) {
        q('INSERT INTO fails(ip, at) VALUES(?, ?)', [$ip, time()]);
        fail('Der Leitungscode stimmt nicht.', 403);
    }
}

// ───────────── Hilfen ─────────────

function newCode(): string
{
    $abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // ohne I und O
    do {
        $c = '';
        for ($i = 0; $i < 5; $i++) $c .= $abc[random_int(0, 23)];
    } while (q('SELECT 1 FROM ex WHERE code = ?', [$c])->fetchColumn());
    return $c;
}
function purge(): void
{
    $old = nowMs() - RETENTION_DAYS * 86400000;
    foreach (['ev', 'person'] as $t) q("DELETE FROM $t WHERE code IN (SELECT code FROM ex WHERE created < ?)", [$old]);
    q('DELETE FROM ex WHERE created < ?', [$old]);
}
function token(): string
{
    return bin2hex(random_bytes(16));
}
function row(string $code): array
{
    $r = q('SELECT * FROM ex WHERE code = ?', [$code])->fetch();
    if (!$r) throw new Stop(['error' => 'Diese Übung gibt es nicht (mehr).'], 404);
    return $r;
}
function clockOf(array $r): array
{
    return ['start' => $r['start'], 'pausedAt' => $r['paused_at'], 'pausedMs' => $r['paused_ms'], 'ended' => $r['ended'], 'v' => $r['cv']];
}
function simT(array $r): float
{
    if ($r['start'] === null) return -1.0;
    $t = (($r['paused_at'] ?? nowMs()) - $r['start'] - $r['paused_ms']) / 1000;
    return $r['ended'] !== null ? min($t, (float) $r['ended']) : $t;
}
function eventsAfter(string $code, int $after): array
{
    $out = [];
    foreach (q('SELECT seq, t, body FROM ev WHERE code = ? AND seq > ? ORDER BY seq LIMIT 2000', [$code, $after]) as $e) {
        $out[] = ['id' => (int) $e['seq'], 't' => (float) $e['t']] + json_decode($e['body'], true);
    }
    return $out;
}
function append(array $r, float $t, array $body): int
{
    if ($r['seq'] >= MAX_EVENTS) throw new Stop(['error' => 'Übung ist zu groß geworden.'], 409);
    $seq = $r['seq'] + 1;
    q('INSERT INTO ev(code, seq, t, body) VALUES(?, ?, ?, ?)', [$r['code'], $seq, floor($t * 10 + 1e-6) / 10, json_encode($body, JSON_UNESCAPED_UNICODE)]);
    q('UPDATE ex SET seq = ? WHERE code = ?', [$seq, $r['code']]);
    return $seq;
}
function snapshot(array $r, int $after): array
{
    return ['now' => nowMs(), 'seq' => (int) $r['seq'], 'clock' => clockOf($r), 'events' => $after < $r['seq'] ? eventsAfter($r['code'], $after) : []];
}
function text(mixed $v, int $max): string
{
    return mb_substr(trim(preg_replace('/[\p{C}]+/u', ' ', is_string($v) ? $v : '') ?? ''), 0, $max);
}
function isTrainer(array $r, mixed $tok): bool
{
    return is_string($tok) && hash_equals($r['tok'], hash('sha256', $tok));
}

// Nur bekannte Felder mit bekanntem Format übernehmen.
function cleanEvent(array $ev): array
{
    $id = fn($v) => is_string($v) && preg_match('/^[A-Za-z0-9_~-]{1,40}$/', $v) ? $v : throw new Stop(['error' => 'Ungültige Angabe'], 400);
    $int = fn($v) => is_int($v) && $v >= 0 && $v < 100000 ? $v : throw new Stop(['error' => 'Ungültige Zahl'], 400);
    $o = ['type' => $id($ev['type'] ?? null)];
    foreach (['p', 'ref'] as $k) if (isset($ev[$k])) $o[$k] = $int($ev[$k]);
    foreach (['m', 'sk', 'u', 'to', 'caseId', 'view', 'pid', 'cid'] as $k) if (isset($ev[$k])) $o[$k] = $id($ev[$k]);
    if (isset($ev['text'])) $o['text'] = text($ev['text'], 300);
    if (isset($ev['h'])) {
        if (!is_array($ev['h']) || count($ev['h']) > 4) throw new Stop(['error' => 'Ungültige Helfer'], 400);
        $o['h'] = array_map($id, array_values($ev['h']));
    }
    foreach (['counts', 'req'] as $k) {
        if (!isset($ev[$k])) continue;
        if (!is_array($ev[$k])) throw new Stop(['error' => 'Ungültige Angabe'], 400);
        $o[$k] = [];
        foreach (array_slice($ev[$k], 0, 6, true) as $n => $v) $o[$k][$id((string) $n)] = min(99, $int($v));
    }
    return $o;
}

// ───────────── Aktionen ─────────────

function aCreate(array $in): array
{
    needPin($in['pin'] ?? null);
    $cfg = $in['cfg'] ?? null;
    if (!is_array($cfg) || !is_array($cfg['patients'] ?? null) || !count($cfg['patients']) || count($cfg['patients']) > 60) fail('Übung ist unvollständig.');
    $json = json_encode($cfg, JSON_UNESCAPED_UNICODE);
    if (strlen($json) > 60000) fail('Übung ist zu groß.');
    return tx(function () use ($json) {
        purge();
        $code = newCode();
        $tok = token();
        q('INSERT INTO ex(code, cfg, tok, created) VALUES(?, ?, ?, ?)', [$code, $json, hash('sha256', $tok), nowMs()]);
        return ['code' => $code, 'token' => $tok];
    });
}

function aJoin(string $code, array $in): array
{
    $name = text($in['name'] ?? '', 24);
    if ($name === '') fail('Bitte einen Namen eingeben.');
    return tx(function () use ($code, $in, $name) {
        $r = row($code);
        if ($r['ended'] !== null) throw new Stop(['error' => 'Diese Übung ist schon beendet.'], 409);
        if ((int) q('SELECT count(*) FROM person WHERE code = ?', [$code])->fetchColumn() >= MAX_PEOPLE) throw new Stop(['error' => 'Die Übung ist voll.'], 409);
        $pid = 'p' . bin2hex(random_bytes(4));
        $tok = token();
        q('INSERT INTO person(code, pid, tok) VALUES(?, ?, ?)', [$code, $pid, hash('sha256', $tok)]);
        $level = in_array($in['level'] ?? '', ['sanh', 'san', 'rs', 'na'], true) ? $in['level'] : 'san';
        append($r, max(-1, simT($r)), ['type' => 'join', 'pid' => $pid, 'name' => $name, 'level' => $level] + (is_string($in['unit'] ?? null) && preg_match('/^[A-Za-z0-9_-]{1,40}$/', $in['unit']) ? ['unit' => $in['unit']] : []));
        return ['pid' => $pid, 'token' => $tok];
    });
}

function aEvent(string $code, array $in): array
{
    $ev = cleanEvent(is_array($in['ev'] ?? null) ? $in['ev'] : []);
    $after = (int) ($in['after'] ?? -1);
    return tx(function () use ($code, $in, $ev, $after) {
        $r = row($code);
        $trainer = isTrainer($r, $in['token'] ?? null);
        $type = $ev['type'];
        // Kam nur die Antwort nicht an, sendet das Gerät dieselbe Handlung (cid) noch einmal
        if (isset($ev['cid']) && q('SELECT 1 FROM ev WHERE code = ? AND instr(body, ?) > 0', [$code, '"cid":"' . $ev['cid'] . '"'])->fetchColumn()) return snapshot($r, max(0, $after));
        if (!$trainer) {
            $pid = q('SELECT pid FROM person WHERE code = ? AND tok = ?', [$code, hash('sha256', (string) ($in['token'] ?? ''))])->fetchColumn();
            if (!$pid) throw new Stop(['error' => 'Du bist auf diesem Gerät nicht angemeldet.'], 403);
            if (!in_array($type, PLAYER_TYPES, true)) throw new Stop(['error' => 'Nicht erlaubt'], 403);
            $ev['by'] = $pid;
        } elseif (!in_array($type, TRAINER_TYPES, true)) {
            throw new Stop(['error' => 'Nicht erlaubt'], 403);
        }
        $free = in_array($type, ANYTIME, true);
        if (!$free) {
            if ($r['ended'] !== null) throw new Stop(['error' => 'Die Übung ist beendet.'], 409);
            if (simT($r) < 0) throw new Stop(['error' => 'Die Übung hat noch nicht begonnen.'], 409);
            if ($r['paused_at'] !== null && !$trainer) throw new Stop(['error' => 'Die Übung ist unterbrochen.'], 409);
            if ($after !== (int) $r['seq']) throw new Stop(['retry' => true] + snapshot($r, $after), 409);
        }
        // Kurze Funklöcher überbrücken: Die Handlung zählt ab dem Tippen, höchstens 60 s zurück
        $t = simT($r);
        $want = $in['t'] ?? null;
        if (!$free && (is_float($want) || is_int($want))) $t = min($t, max($t - 60, (float) $want, 0));
        append($r, $t, $ev);
        return snapshot(row($code), max(0, min($after, (int) $r['seq'])));
    });
}

function aControl(string $code, array $in): array
{
    return tx(function () use ($code, $in) {
        $r = row($code);
        if (!isTrainer($r, $in['token'] ?? null)) throw new Stop(['error' => 'Nur für die Übungsleitung'], 403);
        $now = nowMs();
        switch ($in['op'] ?? '') {
            case 'start':
                if ($r['start'] === null) q('UPDATE ex SET start = ?, cv = cv + 1 WHERE code = ?', [$now + 5000, $code]);
                break;
            case 'pause':
                if ($r['start'] !== null && $r['paused_at'] === null && $r['ended'] === null) q('UPDATE ex SET paused_at = ?, cv = cv + 1 WHERE code = ?', [max($now, $r['start']), $code]);
                break;
            case 'resume':
                if ($r['paused_at'] !== null) q('UPDATE ex SET paused_ms = paused_ms + max(0, ? - paused_at), paused_at = NULL, cv = cv + 1 WHERE code = ?', [$now, $code]);
                break;
            case 'end':
                if ($r['ended'] === null) q('UPDATE ex SET ended = ?, cv = cv + 1 WHERE code = ?', [max(0, round(simT($r), 1)), $code]);
                break;
            case 'delete':
                foreach (['ev', 'person', 'ex'] as $t) q("DELETE FROM $t WHERE code = ?", [$code]);
                return ['deleted' => true];
            default:
                throw new Stop(['error' => 'Unbekannte Aktion'], 400);
        }
        return snapshot(row($code), (int) ($in['after'] ?? 0));
    });
}

// ───────────── Verteiler ─────────────

try {
    $a = (string) ($_GET['a'] ?? '');
    $code = strtoupper((string) ($_GET['code'] ?? ''));
    if ($code !== '' && !preg_match('/^[A-Z]{5}$/', $code)) fail('Der Code besteht aus fünf Buchstaben.');
    if ($a === 'poll') {
        if (random_int(1, 500) === 1) tx(function () {
            purge();
            return [];
        });
        $r = row($code);
        $after = max(0, (int) ($_GET['after'] ?? 0));
        out(snapshot($r, $after) + (isset($_GET['full']) ? ['cfg' => json_decode($r['cfg'], true)] : []));
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Unbekannte Anfrage', 405);
    $raw = file_get_contents('php://input', false, null, 0, 80000);
    $in = json_decode((string) $raw, true);
    if (!is_array($in)) fail('Ungültige Anfrage');
    out(match ($a) {
        'pin' => (function () use ($in) {
            needPin($in['pin'] ?? null);
            $new = $in['new'] ?? null;
            if ($new !== null) {
                if (!is_string($new) || mb_strlen(trim($new)) < 6) fail('Der neue Code braucht mindestens 6 Zeichen.');
                q("INSERT OR REPLACE INTO meta(k, v) VALUES('pin', ?)", [password_hash(trim($new), PASSWORD_DEFAULT)]);
            }
            return ['ok' => true];
        })(),
        'create' => aCreate($in),
        'join' => aJoin($code, $in),
        'event' => aEvent($code, $in),
        'control' => aControl($code, $in),
        default => fail('Unbekannte Anfrage', 404),
    });
} catch (Stop $s) {
    out($s->data, $s->status);
} catch (Throwable $e) {
    error_log('DPS: ' . $e->getMessage());
    fail('Serverfehler', 500);
}
