<?php
header('Content-Type: application/json');

require __DIR__.'/../../app/EmailService.php';

if ($_SERVER["REQUEST_METHOD"] != "POST") {
    http_response_code(405);
    echo json_encode(["error" => "Method Not Allowed"]);
    exit;
}

EmailService::handleRequest();

