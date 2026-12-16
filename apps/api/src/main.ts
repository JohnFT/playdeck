import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

const app = await NestFactory.create(AppModule, { cors: { origin: true, credentials: true } });
app.enableShutdownHooks();
const port = Number(process.env['PORT'] ?? 3000);
await app.listen(port, '0.0.0.0');
console.log(`API + Socket.IO listening on :${port}`);
