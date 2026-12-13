<?php
require_once 'koneksi.php';

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $memberId = trim($_GET['member_id'] ?? '');
    $type = trim($_GET['type'] ?? '');
    $note = trim($_GET['note'] ?? '');
    $from = trim($_GET['from'] ?? '');
    $to = trim($_GET['to'] ?? '');
    $kind = trim($_GET['kind'] ?? '');

    $sql = "
        SELECT * FROM (
            SELECT
                p.id AS source_id,
                CONCAT('income-', p.id) AS id,
                'income' AS kind,
                p.paid_date AS date,
                p.member_id,
                m.name AS member_name,
                d.name AS type_name,
                p.note,
                p.amount
            FROM payments p
            JOIN members m ON m.id = p.member_id
            JOIN dues d ON d.id = p.due_id

            UNION ALL

            SELECT
                e.id AS source_id,
                CONCAT('expense-', e.id) AS id,
                'expense' AS kind,
                e.expense_date AS date,
                NULL AS member_id,
                '-' AS member_name,
                e.category AS type_name,
                e.note,
                e.amount
            FROM expenses e
        ) AS all_tx
        WHERE 1=1
    ";

    $params = [];
    if ($kind === 'income' || $kind === 'expense') {
        $sql .= " AND kind = ? ";
        $params[] = $kind;
    }
    if ($memberId !== '') {
        $sql .= " AND member_id = ? ";
        $params[] = (int)$memberId;
    }
    if ($type !== '') {
        $sql .= " AND type_name LIKE ? ";
        $params[] = "%$type%";
    }
    if ($note !== '') {
        $sql .= " AND note LIKE ? ";
        $params[] = "%$note%";
    }
    if ($from !== '') {
        $sql .= " AND date >= ? ";
        $params[] = $from;
    }
    if ($to !== '') {
        $sql .= " AND date <= ? ";
        $params[] = $to;
    }

    $sql .= " ORDER BY date DESC, source_id DESC ";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    $totalIncome = 0;
    $totalExpense = 0;
    foreach ($rows as $r) {
        if ($r['kind'] === 'income') $totalIncome += (int)$r['amount'];
        else $totalExpense += (int)$r['amount'];
    }

    sendJson([
        'transactions' => $rows,
        'summary' => [
            'count' => count($rows),
            'total_income' => $totalIncome,
            'total_expense' => $totalExpense,
            'net' => $totalIncome - $totalExpense
        ]
    ]);
}

if ($method === 'DELETE') {
    $compositeId = $_GET['id'] ?? '';
    $parts = explode('-', $compositeId);
    if (count($parts) !== 2 || !in_array($parts[0], ['income', 'expense'], true)) {
        sendJson(['message' => 'Format ID transaksi tidak valid.'], 400);
    }

    $table = $parts[0] === 'income' ? 'payments' : 'expenses';
    $rawId = (int)$parts[1];

    $stmt = $pdo->prepare("DELETE FROM $table WHERE id = ?");
    $stmt->execute([$rawId]);
    sendJson(['message' => 'Transaksi berhasil dihapus.']);
}