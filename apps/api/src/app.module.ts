import { Module } from '@nestjs/common';
import { join } from 'node:path';
import { GameGateway } from './game/game.gateway';
import { SessionManager } from './game/session-manager';
import { FileSessionStore } from './game/session-store';
import { HealthController } from './health.controller';

/** DATA_DIR=off disables persistence (tests); default is apps/api/data. */
const dataDir = process.env['DATA_DIR'] ?? join(process.cwd(), 'data');

@Module({
  controllers: [HealthController],
  providers: [
    {
      provide: SessionManager,
      useFactory: () => new SessionManager(Date.now, dataDir === 'off' ? null : new FileSessionStore(dataDir)),
    },
    GameGateway,
  ],
})
export class AppModule {}
