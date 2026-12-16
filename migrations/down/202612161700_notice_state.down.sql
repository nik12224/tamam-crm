-- Откат 202612161700_notice_state.sql: отметки «прочитано» и «уже всплывало» теряются, уведомления покажутся заново.
DROP TABLE IF EXISTS notice_state;
