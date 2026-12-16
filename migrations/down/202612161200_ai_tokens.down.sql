-- Откат 202612161200_ai_tokens.sql. Все токены нейросетей и их журнал удаляются, лиды не трогаются.
DROP TABLE IF EXISTS ai_log;
DROP TABLE IF EXISTS ai_tokens;
