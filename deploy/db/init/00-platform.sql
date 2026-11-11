-- 預設任何角色都能連 postgres 這個管理用資料庫；專案角色不需要，收回。
REVOKE CONNECT ON DATABASE postgres FROM PUBLIC;
