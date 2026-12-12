import { Module } from '@nestjs/common';
import { Db } from './db';
import { HealthController } from './health.controller';
import { ResourcesController } from './resources.controller';
import { ReservationsController } from './reservations.controller';
import { ReservationsService } from './reservations.service';

@Module({
  controllers: [HealthController, ResourcesController, ReservationsController],
  providers: [Db, ReservationsService],
})
export class AppModule {}
