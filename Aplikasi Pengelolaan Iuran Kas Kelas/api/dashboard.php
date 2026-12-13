<?php
require_once 'koneksi.php';

$totalIncome = (int)$pdo->query("SELECT COALESCE(SUM(amount), 0) FROM payments")->fetchColumn();
$totalExpense = (int)$pdo->query("SELECT COALESCE(SUM(amount), 0) FROM expenses")->fetchColumn();
$totalMembers = (int)$pdo->query("SELECT COUNT(*) FROM members")->fetchColumn();

$ym = date('Y-m');
$stmtIn = $pdo->prepare("SELECT COALESCE(SUM(amount), 0) FROM payments WHERE DATE_FORMAT(paid_date, '%Y-%m') = ?");
$stmtIn->execute([$ym]);
$monthIncome = (int)$stmtIn->fetchColumn();

$stmtOut = $pdo->prepare("SELECT COALESCE(SUM(amount), 0) FROM expenses WHERE DATE_FORMAT(expense_date, '%Y-%m') = ?");
$stmtOut->execute([$ym]);
$monthExpense = (int)$stmtOut->fetchColumn();

$recent = $pdo->query("
    SELECT * FROM (
        SELECT
            p.id AS source_id,
            'income' AS kind,
            p.paid_date AS date,
            d.name AS type_name,
            CONCAT(m.name, IF(p.note != '', CONCAT(' — ', p.note), '')) AS description,
            p.amount
        FROM payments p
        JOIN members m ON m.id = p.member_id
        JOIN dues d ON d.id = p.due_id

        UNION ALL

        SELECT
            e.id AS source_id,
            'expense' AS kind,
            e.expense_date AS date,
            e.category AS type_name,
            e.note AS description,
            e.amount
        FROM expenses e
    ) AS combined
    ORDER BY date DESC, source_id DESC
    LIMIT 5
")->fetchAll();

sendJson([
    'total_income' => $totalIncome,
    'total_expense' => $totalExpense,
    'balance' => $totalIncome - $totalExpense,
    'total_members' => $totalMembers,
    'month_income' => $monthIncome,
    'month_expense' => $monthExpense,
    'month_net' => $monthIncome - $monthExpense,
    'recent_transactions' => $recent
]);