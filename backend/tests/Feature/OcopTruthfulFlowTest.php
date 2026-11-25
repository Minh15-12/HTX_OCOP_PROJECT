<?php

namespace Tests\Feature;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Support\Str;
use Modules\Ocop\Dossier\Domain\Entities\OcopApplication;
use Tests\TestCase;

class OcopTruthfulFlowTest extends TestCase
{
    public function test_ocop_application_can_transition_from_ready_for_submission_to_submitted_and_locks(): void
    {
        $app = new OcopApplication(
            id: (string) Str::uuid(),
            cooperativeId: (string) Str::uuid(),
            productId: (string) Str::uuid(),
            criteriaVersionId: (string) Str::uuid(),
            applicationNumber: 'OCOP-2026-001',
            status: 'SELF_ASSESSING'
        );

        $app->markReadyForSubmission(11, 11);
        $this->assertEquals('READY_FOR_SUBMISSION', $app->status);

        $app->submit(11, 11);
        $this->assertEquals('SUBMITTED', $app->status);
        $this->assertNotNull($app->submittedAt);

        $this->expectException(DomainException::class);
        $app->assertEditable();
    }
}
