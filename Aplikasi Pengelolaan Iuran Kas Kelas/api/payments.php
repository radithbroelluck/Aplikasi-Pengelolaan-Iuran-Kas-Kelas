<?php
require_once 'koneksi.php';

$method = $_SERVER['REQUEST_METHOD'];
$id = isset($_GET['id']) ? (int)$_GET['id'] : 0;

if ($method === 'GET') {
    $stmt = $pdo->query("
        SELECT
            p.id, p.member_id, m.name AS member_name, m.member_no,
            p.due_id, d.name AS due_name, p.amount, p.paid_date, p.note
        FROM payments p
        JOIN members m ON m.id = p.member_id
        JOIN dues d ON d.id = p.due_id
        ORDER BY p.paid_date DESC, p.id DESC
    ");
    sendJson($stmt->fetchAll());
}

if ($method === 'POST') {
    $data = getJsonInput();
    $memberId = (int)($data['member_id'] ?? 0);
    $dueId = (int)($data['due_id'] ?? 0);
    $amount = (int)($data['amount'] ?? 0);
    $paidDate = trim($data['paid_date'] ?? '');
    $note = trim($data['note'] ?? '');

    if ($memberId <= 0 || $dueId <= 0 || $amount <= 0 || $paidDate === '') {
        sendJson(['message' => 'Anggota, jenis iuran, jumlah (> 0), dan tanggal wajib diisi.'], 400);
    }

    try {
        $stmt = $pdo->prepare("
            INSERT INTO payments (member_id, due_id, amount, paid_date, note)
            VALUES (?, ?, ?, ?, ?)
        ");
        $stmt->execute([$memberId, $dueId, $amount, $paidDate, $note]);
        sendJson(['id' => (int)$pdo->lastInsertId(), 'message' => 'Pembayaran berhasil dicatat.'], 201);
    } catch (PDOException $e) {
        sendJson(['message' => 'Anggota atau jenis iuran tidak valid.'], 400);
    }
}

if ($method === 'DELETE') {
    if ($id <= 0) sendJson(['message' => 'ID pembayaran tidak valid.'], 400);

    $stmt = $pdo->prepare("DELETE FROM payments WHERE id = ?");
    $stmt->execute([$id]);
    sendJson(['message' => 'Pembayaran berhasil dihapus.']);
}