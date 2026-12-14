import 'dotenv/config';
import { createApp } from './app.js';
import { initializeDatabase } from './db/init.js';
import { startPushScheduler } from './services/pushScheduler.js';
const PORT = Number(process.env.PORT || 3000);
const app = createApp();

// Abre a porta ANTES de inicializar o banco. No plano gratuito o Render
// suspende o serviço ocioso e a inicialização do banco (dezenas de consultas
// em sequência, com o Neon também acordando) levava de 25 a 40 s; nesse
// intervalo o Render respondia 503 para todo mundo, inclusive para o monitor
// do UptimeRobot, gerando alerta de "DOWN" mesmo com o site íntegro.
// Ouvindo primeiro, a página abre na hora e as consultas aguardam o banco
// acordar em vez de falhar. O esquema já existe em produção e a
// inicialização é idempotente, então rodá-la em segundo plano é seguro.
app.listen(PORT, () =>
  console.log(`Açaí da Roça disponível na porta ${PORT}`)
);

async function initializeWithRetry(attempt = 1) {
  try {
    await initializeDatabase();
    // Lembrete diário por push (só liga se houver banco e chaves VAPID).
    startPushScheduler();
  } catch (error) {
    console.error(
      `Falha ao inicializar o banco (tentativa ${attempt}):`,
      error.message
    );
    // Não derruba o processo: a página continua no ar, /api/health/db
    // responde 503 e o monitor externo avisa. Tenta de novo algumas vezes,
    // pois a causa mais comum é o banco ainda acordando.
    if (attempt < 3)
      setTimeout(() => initializeWithRetry(attempt + 1), 5000);
  }
}

if (process.env.DATABASE_URL) initializeWithRetry();
else
  console.warn(
    'DATABASE_URL ausente: APIs de dados não estarão disponíveis. Configure o .env.'
  );
