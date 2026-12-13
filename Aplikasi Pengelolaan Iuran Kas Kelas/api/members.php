<?php
require_once 'koneksi.php';

$method = $_SERVER['REQUEST_METHOD'];
$id = isset($_GET['id']) ? (int)$_GET['id'] : 0;

if ($method === 'GET') {
    $search = trim($_GET['search'] ?? '');
    $sql = "
        SELECT m.id, m.name, m.member_no, COALESCE(SUM(p.amount), 0) AS total_paid
        FROM members m
        LEFT JOIN payments p ON p.member_id = m.id
    ";
    $params = [];
    if ($search !== '') {
        $sql .= " WHERE m.name LIKE ? OR m.member_no LIKE ? ";
        $params[] = "%$search%";
        $params[] = "%$search%";
    }
    $sql .= " GROUP BY m.id ORDER BY m.name ASC ";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    sendJson($stmt->fetchAll());
}

if ($method === 'POST') {
    $data = getJsonInput();
    $name = trim($data['name'] ?? '');
    $memberNo = trim($data['member_no'] ?? '');

    if ($name === '' || $memberNo === '') {
        sendJson(['message' => 'Nama dan NIS/nomor anggota wajib diisi.'], 400);
    }

    try {
        $stmt = $pdo->prepare("INSERT INTO members (name, member_no) VALUES (?, ?)");
        $stmt->execute([$name, $memberNo]);
        sendJson([
            'id' => (int)$pdo->lastInsertId(),
            'name' => $name,
            'member_no' => $memberNo,
            'total_paid' => 0
        ], 201);
    } catch (PDOException $e) {
        if ($e->getCode() === '23000') {
            sendJson(['message' => 'NIS / nomor anggota sudah terdaftar.'], 409);
        }
        sendJson(['message' => 'Gagal menambah anggota.'], 500);
    }
}

if ($method === 'PUT') {
    if ($id <= 0) sendJson(['message' => 'ID anggota tidak valid.'], 400);

    $data = getJsonInput();
    $name = trim($data['name'] ?? '');
    $memberNo = trim($data['member_no'] ?? '');

    if ($name === '' || $memberNo === '') {
        sendJson(['message' => 'Nama dan NIS/nomor anggota wajib diisi.'], 400);
    }

    try {
        $stmt = $pdo->prepare("UPDATE members SET name = ?, member_no = ? WHERE id = ?");
        $stmt->execute([$name, $memberNo, $id]);
        sendJson(['message' => 'Data anggota berhasil diperbarui.']);
    } catch (PDOException $e) {
        if ($e->getCode() === '23000') {
            sendJson(['message' => 'NIS / nomor anggota sudah digunakan anggota lain.'], 409);
        }
        sendJson(['message' => 'Gagal mengubah data anggota.'], 500);
    }
}

if ($method === 'DELETE') {
    if ($id <= 0) sendJson(['message' => 'ID anggota tidak valid.'], 400);

    $stmt = $pdo->prepare("DELETE FROM members WHERE id = ?");
    $stmt->execute([$id]);
    sendJson(['message' => 'Anggota berhasil dihapus.']);
}