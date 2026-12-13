<?php
require_once 'koneksi.php';

$method = $_SERVER['REQUEST_METHOD'];
$id = isset($_GET['id']) ? (int)$_GET['id'] : 0;

if ($method === 'GET') {
    $stmt = $pdo->query("SELECT id, name, amount FROM dues ORDER BY id DESC");
    sendJson($stmt->fetchAll());
}

if ($method === 'POST') {
    $data = getJsonInput();
    $name = trim($data['name'] ?? '');
    $amount = (int)($data['amount'] ?? 0);

    if ($name === '' || $amount <= 0) {
        sendJson(['message' => 'Nama iuran dan nominal standar (> 0) wajib valid.'], 400);
    }

    $stmt = $pdo->prepare("INSERT INTO dues (name, amount) VALUES (?, ?)");
    $stmt->execute([$name, $amount]);
    sendJson([
        'id' => (int)$pdo->lastInsertId(),
        'name' => $name,
        'amount' => $amount
    ], 201);
}

if ($method === 'PUT') {
    if ($id <= 0) sendJson(['message' => 'ID jenis iuran tidak valid.'], 400);

    $data = getJsonInput();
    $name = trim($data['name'] ?? '');
    $amount = (int)($data['amount'] ?? 0);

    if ($name === '' || $amount <= 0) {
        sendJson(['message' => 'Nama iuran dan nominal standar (> 0) wajib valid.'], 400);
    }

    $stmt = $pdo->prepare("UPDATE dues SET name = ?, amount = ? WHERE id = ?");
    $stmt->execute([$name, $amount, $id]);
    sendJson(['message' => 'Jenis iuran berhasil diperbarui.']);
}

if ($method === 'DELETE') {
    if ($id <= 0) sendJson(['message' => 'ID jenis iuran tidak valid.'], 400);

    try {
        $stmt = $pdo->prepare("DELETE FROM dues WHERE id = ?");
        $stmt->execute([$id]);
        sendJson(['message' => 'Jenis iuran berhasil dihapus.']);
    } catch (PDOException $e) {
        if ($e->getCode() === '23000') {
            sendJson(['message' => 'Jenis iuran tidak bisa dihapus karena sudah dipakai di pembayaran.'], 409);
        }
        sendJson(['message' => 'Gagal menghapus jenis iuran.'], 500);
    }
}