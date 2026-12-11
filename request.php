<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');

function respond(int $status, array $body): never {
    http_response_code($status);
    echo json_encode($body);
    exit;
}

function setting(string $name): string {
    $value = getenv($name);
    return is_string($value) ? trim($value) : '';
}

function analyticsSettings(): array {
    $ga = setting('SAPA_GA4_ID');
    $metrika = setting('SAPA_METRIKA_ID');
    return array_filter([
        'ga4' => preg_match('/^G-[A-Z0-9]{6,20}$/D', $ga) ? $ga : '',
        'metrika' => preg_match('/^[1-9][0-9]{3,11}$/D', $metrika) ? $metrika : '',
    ]);
}

function attribution(): array {
    $result = [];
    foreach (['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as $field) {
        $value = $_POST[$field] ?? '';
        if (is_string($value) && strlen($value) <= 240 &&
            preg_match('/^[\p{L}\p{N} ._\-]{1,80}$/uD', $value)) {
            $result[strtoupper($field)] = $value;
        }
    }
    $channel = $_POST['channel'] ?? '';
    if (!isset($result['UTM_SOURCE']) && is_string($channel) &&
        in_array($channel, ['direct', 'google', 'yandex', 'referral'], true)) {
        $result['UTM_SOURCE'] = $channel;
        $result['UTM_MEDIUM'] ??= match ($channel) {
            'google', 'yandex' => 'organic',
            'referral' => 'referral',
            default => 'none',
        };
    }
    return $result;
}

function sendToBitrix(string $endpoint, array $data, string $message, array $traffic, string $reference): bool {
    // The configured endpoint is server-only. Redirects are disabled to keep lead data on that endpoint.
    if (!extension_loaded('curl') ||
        !preg_match('~^https://[a-z0-9][a-z0-9.-]+/rest/[1-9][0-9]*/[a-z0-9_-]+/crm\.lead\.add(?:\.json)?$~iD', $endpoint)) {
        return false;
    }
    $fields = [
        'TITLE' => 'Заявка на испытания · ' . $reference,
        'NAME' => $data['name'],
        'PHONE' => [['VALUE' => $data['phone'], 'VALUE_TYPE' => 'WORK']],
        'COMMENTS' => $message,
        'SOURCE_ID' => 'WEB',
        'OPENED' => 'N',
    ] + $traffic;
    if ($data['email'] !== '') {
        $fields['EMAIL'] = [['VALUE' => $data['email'], 'VALUE_TYPE' => 'WORK']];
    }
    $owner = setting('SAPA_BITRIX_ASSIGNED_ID');
    if (preg_match('/^[1-9][0-9]{0,8}$/D', $owner)) {
        $fields['ASSIGNED_BY_ID'] = (int) $owner;
    }
    $client = curl_init($endpoint);
    if ($client === false) {
        return false;
    }
    curl_setopt_array($client, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => json_encode([
            'fields' => $fields,
            'params' => ['REGISTER_SONET_EVENT' => 'Y'],
        ], JSON_THROW_ON_ERROR),
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Accept: application/json'],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_CONNECTTIMEOUT => 3,
        CURLOPT_TIMEOUT => 7,
    ]);
    $response = curl_exec($client);
    $status = curl_getinfo($client, CURLINFO_RESPONSE_CODE);
    $decoded = is_string($response) ? json_decode($response, true) : null;
    return $status >= 200 && $status < 300 && is_array($decoded) &&
        empty($decoded['error']) && filter_var($decoded['result'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]) !== false;
}

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'POST'], true)) {
    header('Allow: GET, POST');
    respond(405, ['ok' => false]);
}
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if (($origin !== '' && $origin !== 'https://kzsapazert.kz') ||
    ($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'cross-site') {
    respond(403, ['ok' => false]);
}
if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 16384) {
    respond(413, ['ok' => false]);
}
if (!session_start([
    'cookie_secure' => true,
    'cookie_httponly' => true,
    'cookie_samesite' => 'Lax',
    'use_strict_mode' => true,
])) {
    respond(503, ['ok' => false]);
}
if ($method === 'GET') {
    if (!isset($_SESSION['form_token']) || time() - ($_SESSION['form_issued'] ?? 0) > 7200) {
        $_SESSION['form_token'] = bin2hex(random_bytes(32));
        $_SESSION['form_issued'] = time();
    }
    respond(200, ['token' => $_SESSION['form_token'], 'analytics' => analyticsSettings()]);
}

$token = $_POST['token'] ?? '';
if (!is_string($token) || !isset($_SESSION['form_token']) ||
    time() - ($_SESSION['form_issued'] ?? 0) > 7200 || !hash_equals($_SESSION['form_token'], $token)) {
    respond(422, ['ok' => false, 'error' => 'token']);
}
if (($_POST['website'] ?? '') !== '') {
    respond(422, ['ok' => false]);
}
$data = [];
foreach (['name' => 100, 'phone' => 50, 'email' => 150, 'project' => 1000, 'service' => 100] as $field => $limit) {
    $value = $_POST[$field] ?? '';
    if (!is_string($value) || strlen($value) > $limit * 4 ||
        preg_match_all('/./us', $value) === false || preg_match('/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/', $value)) {
        respond(400, ['ok' => false]);
    }
    $data[$field] = trim($value);
    if (preg_match_all('/./us', $data[$field]) > $limit ||
        ($field !== 'project' && preg_match('/[\r\n\t]/', $data[$field]))) {
        respond(400, ['ok' => false]);
    }
}
$services = [
    'soil' => 'Испытания грунтов',
    'concrete' => 'Испытания бетона',
    'asphalt' => 'Испытания асфальтобетона',
    'aggregates' => 'Испытания песка, щебня и нерудных материалов',
    'onsite' => 'Выездные лабораторные испытания',
    'other' => 'Другое',
];
if ($data['name'] === '' || !preg_match('/^\+?[0-9() .\-]{5,50}$/D', $data['phone']) ||
    strlen(preg_replace('/\D/', '', $data['phone'])) < 5 ||
    ($data['email'] !== '' && !filter_var($data['email'], FILTER_VALIDATE_EMAIL)) ||
    ($data['service'] !== '' && !isset($services[$data['service']]))) {
    respond(400, ['ok' => false]);
}
if (time() - ($_SESSION['last_request'] ?? 0) < 30) {
    respond(429, ['ok' => false]);
}
$_SESSION['last_request'] = time();
$reference = bin2hex(random_bytes(8));
$traffic = attribution();
$details = "Номер заявки: {$reference}";
$page = $_POST['landing_path'] ?? '';
if (is_string($page) && in_array($page, ['/', '/kk/', '/en/', '/zh/'], true)) {
    $details .= "\nВходная страница: https://kzsapazert.kz{$page}";
}
if ($data['service'] !== '') {
    $details .= "\nУслуга: {$services[$data['service']]}";
}
if ($data['project'] !== '') {
    $details .= "\nОписание: {$data['project']}";
}
foreach ($traffic as $key => $value) {
    $details .= "\n{$key}: {$value}";
}
$message = "Имя: {$data['name']}\nТелефон: {$data['phone']}\nПочта: {$data['email']}\n{$details}";
$headers = [
    'From' => 'website@kzsapazert.kz',
    'Content-Type' => 'text/plain; charset=UTF-8',
    'MIME-Version' => '1.0',
];
if ($data['email'] !== '') {
    $headers['Reply-To'] = $data['email'];
}
$endpoint = setting('SAPA_BITRIX_LEAD_ENDPOINT');
$crm = $endpoint !== '' && sendToBitrix($endpoint, $data, $details, $traffic, $reference);
if ($endpoint !== '' && !$crm) {
    error_log('sapa: CRM delivery failed for inquiry ' . $reference);
}
$recipient = setting('SAPA_LEAD_NOTIFICATION_EMAIL');
if (!filter_var($recipient, FILTER_VALIDATE_EMAIL)) {
    $recipient = 'kz.sapa.zertkhanasy@mail.ru';
}
$sent = mail($recipient, '=?UTF-8?B?' . base64_encode('Заявка с сайта kzsapazert.kz') . '?=', $message, $headers);
if (!$sent) {
    error_log('sapa: email delivery failed for inquiry ' . $reference);
}
if (!$sent && !$crm) {
    respond(502, ['ok' => false]);
}
unset($_SESSION['form_token'], $_SESSION['form_issued']);
respond(200, ['ok' => true]);
