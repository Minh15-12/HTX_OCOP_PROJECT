<?php

namespace App\Shared\Presentation\Http\Controllers;

use App\Shared\Application\Responses\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Redis;
use Throwable;

class HealthController extends BaseController
{
    public function check(): JsonResponse
    {
        $dbStatus = 'OK';
        $dbLatency = null;
        try {
            $start = microtime(true);
            DB::connection()->getPdo();
            $dbLatency = round((microtime(true) - $start) * 1000, 2).'ms';
        } catch (Throwable) {
            $dbStatus = 'ERROR';
        }

        $redisStatus = 'OK';
        $redisLatency = null;
        try {
            $start = microtime(true);
            Redis::connection()->ping();
            $redisLatency = round((microtime(true) - $start) * 1000, 2).'ms';
        } catch (Throwable) {
            $redisStatus = 'ERROR';
        }

        $allOk = ($dbStatus === 'OK');

        return ApiResponse::success(
            data: [
                'status' => $allOk ? 'HEALTHY' : 'DEGRADED',
                'services' => [
                    'database' => [
                        'status' => $dbStatus,
                        'latency' => $dbLatency,
                    ],
                    'redis' => [
                        'status' => $redisStatus,
                        'latency' => $redisLatency,
                    ],
                ],
                'environment' => [
                    'name' => config('app.env'),
                    'timezone' => config('app.timezone'),
                ],
            ],
            message: $allOk ? 'Hệ thống đang hoạt động bình thường' : 'Hệ thống đang gặp sự cố kết nối dịch vụ lõi',
            status: $allOk ? 200 : 503
        );
    }
}
