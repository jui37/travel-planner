-- 為一個專案建立專屬的角色與資料庫。每個專案共用這一份。
-- 用法（以 postgres 身分）：psql -v name=<專案> -v password=<密碼> -f create-project.sql
-- 結果：角色 <專案>_app（可登入）擁有資料庫 <專案>；其他角色（含其他專案）連不進來。
\set ON_ERROR_STOP on
\set app_role :name _app

CREATE ROLE :"app_role" LOGIN PASSWORD :'password';
CREATE DATABASE :"name" OWNER :"app_role";
REVOKE CONNECT ON DATABASE :"name" FROM PUBLIC;
