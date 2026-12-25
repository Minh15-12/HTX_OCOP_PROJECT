<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            SystemReferenceSeeder::class,
            AgrochemicalCatalogSeeder::class,
            ChartOfAccountSeeder::class,
            CouncilLevelSeeder::class,
            UserSeeder::class,
            MemberSeeder::class,
            OcopSweetPalermoCriteriaSeeder::class,
            OcopQd148AllProductSetsSeeder::class,
            OcopCriteria2025Qd1489Seeder::class,
            HtxTanTienFullSystemSeeder::class,
            OcopEvidenceAndEvaluationSeeder::class,
            RichOperationalDatasetSeeder::class,
            VietGapLogbookOperationalSeeder::class,
            CropSeasonPlotAndBomSeeder::class,
            FarmingLogFieldOperationsSeeder::class,
            DurableToolAndInventorySeeder::class,
            AgrochemicalWarehouseCatalogSeeder::class,
            OcopRealDossierAnalyticsSeeder::class,
            EnrichWebGisPolygonsSeeder::class,
            HistoricalFullLifecycleSeeder::class,
            IcsTriageAndTankMixDemoSeeder::class,
            FinanceAccountingReconciliationSeeder::class,
            OcopCompleteDemoEvidencesSeeder::class,
        ]);
    }
}
