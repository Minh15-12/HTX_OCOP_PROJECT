import { execSync } from 'child_process';

const phpScript = `
require 'vendor/autoload.php';
$app = require_once 'bootstrap/app.php';
$app->make(Illuminate\\Contracts\\Console\\Kernel::class)->bootstrap();
$v = Modules\\Ocop\\Evidence\\Infrastructure\\Persistence\\Models\\EvidenceVersionModel::orderBy('created_at', 'desc')->first();
if ($v) {
    $content = Illuminate\\Support\\Facades\\Storage::disk('minio')->get($v->file_reference);
    $calc = hash('sha256', $content);
    echo "FILE: " . $v->file_name . "\\n";
    echo "DB_HASH: " . $v->checksum . "\\n";
    echo "MINIO_HASH: " . $calc . "\\n";
    echo "MATCH: " . ($v->checksum === $calc ? "YES" : "NO") . "\\n";
} else {
    echo "NO_VERSION_FOUND\\n";
}
`;

try {
  const output = execSync(`docker exec htx-ocop-backend php -r "${phpScript.replace(/\n/g, ' ')}"`, { encoding: 'utf-8' });
  console.log(output);
} catch (err) {
  console.error('Error:', err.message);
}
