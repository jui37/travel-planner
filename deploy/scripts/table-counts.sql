-- public schema 每張表的精確列數，輸出「表名<TAB>列數」。
-- backup.sh 在備份時記一份，restore-check.sh 在還原後算一份，兩邊用同一個查詢比對。
SELECT table_name,
       (xpath('/row/c/text()',
              query_to_xml(format('SELECT count(*) AS c FROM %I.%I', table_schema, table_name),
                           false, true, '')))[1]::text
FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
ORDER BY table_name;
