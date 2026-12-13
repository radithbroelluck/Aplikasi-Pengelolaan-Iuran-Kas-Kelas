<?php
require_once 'koneksi.php';

$from = trim($_GET['from'] ?? '');
$to = trim($_GET['to'] ?? '');

// 1. Rekap pembayaran tiap anggota pada periode
$memberSql = "
    SELECT
        m.id AS member_id,
        m.name,
        m.member_no,
        COUNT(p.id) AS tx_count,
        COALESCE(SUM(p.amount), 0) AS total_payment
    FROM members m
    LEFT JOIN payments p ON p.member_id = m.id
";
$memberParams = [];
if ($from !== '') {
    $memberSql .= " AND p.paid_date >= ? ";
    $memberParams[] = $from;
}
if ($to !== '') {
    $memberSql .= " AND p.paid_date <= ? ";
    $memberParams[] = $to;
}
$memberSql .= " GROUP BY m.id ORDER BY m.name ASC ";

$stmtMember = $pdo->prepare($memberSql);
$stmtMember->execute($memberParams);
$memberSummary = $stmtMember->fetchAll();

// 2. Buku kas kronologis (untuk menghitung saldo berjalan)
$cashSql = "
    SELECT * FROM (
        SELECT
            p.id AS source_id,
            'income' AS kind,
            p.paid_date AS date,
            CONCAT(d.name, ' - ', m.name, IF(p.note != '', CONCAT(' (', p.note, ')'), '')) AS description,
            p.amount
        FROM payments p
        JOIN members m ON m.id = p.member_id
        JOIN dues d ON d.id = p.due_id

        UNION ALL

        SELECT
            e.id AS source_id,
            'expense' AS kind,
            e.expense_date AS date,
            CONCAT(e.category, ' — ', e.note) AS description,
            e.amount
        FROM expenses e
    ) AS book
    WHERE 1=1
";
$cashParams = [];
if ($from !== '') {
    $cashSql .= " AND date >= ? ";
    $cashParams[] = $from;
}
if ($to !== '') {
    $cashSql .= " AND date <= ? ";
    $cashParams[] = $to;
}
$cashSql .= " ORDER BY date ASC, source_id ASC ";

$stmtCash = $pdo->prepare($cashSql);
$stmtCash->execute($cashParams);
$rows = $stmtCash->fetchAll();

$incomePeriod = 0;
$expensePeriod = 0;
$runningBalance = 0;
$cashbook = [];

foreach ($rows as $row) {
    $inc = $row['kind'] === 'income' ? (int)$row['amount'] : 0;
    $exp = $row['kind'] === 'expense' ? (int)$row['amount'] : 0;
    $incomePeriod += $inc;
    $expensePeriod += $exp;
    $runningBalance += ($inc - $exp);

    $cashbook[] = [
        'date' => $row['date'],
        'description' => $row['description'],
        'income' => $inc,
        'expense' => $exp,
        'running_balance' => $runningBalance
    ];
}

sendJson([
    'summary' => [
        'income' => $incomePeriod,
        'expense' => $expensePeriod,
        'net' => $incomePeriod - $expensePeriod
    ],
    'member_summary' => $memberSummary,
    'cashbook' => $cashbook
]);