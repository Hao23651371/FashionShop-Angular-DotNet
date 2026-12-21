# Chạy với dữ liệu demo FashionShop và API đang hoạt động. Không sửa dữ liệu.
param([string]$BaseUrl = 'http://localhost:5000/api/v1')
$ErrorActionPreference = 'Stop'
function Test-ShopChat([string]$Question, [string]$Expected, [string]$History = '', [bool]$Cards = $false, [int]$MaxCards = 5, [bool]$RequireStock = $true) {
    $turns = @()
    if ($History) { $turns += @{role='user'; content=$History} }
    $json = @{message=$Question; history=$turns} | ConvertTo-Json -Depth 4
    $response = Invoke-WebRequest -UseBasicParsing -Method Post -Uri "$BaseUrl/chatbot/stream" -TimeoutSec 120 -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($json))
    if ($response.Content -notmatch $Expected) { throw "Sai nội dung khi hỏi $Question" }
    if ($Cards) {
        $ids = ($response.Headers['X-Product-Ids'] -join ',') -split ','
        if ($MaxCards -gt 0 -and $ids.Count -gt $MaxCards) { throw 'Quá số thẻ sản phẩm' }
        foreach ($id in $ids) {
            if ($id -notmatch '^[1-9][0-9]*$') { throw "Thiếu ID khi hỏi $Question" }
            $product = Invoke-RestMethod "$BaseUrl/chatbot/products/$id"
            if ($product.id -ne $id -or ($RequireStock -and $product.totalStock -le 0)) { throw "Sai thẻ $id" }
        }
    }
    Write-Output "OK $Question"
}
Test-ShopChat 'mình mún tìm các đồ đi núi' 'jogger|dry-fit|áo khoác' '' $true
Test-ShopChat 'còn màu đen size M?' 'Đen / M: [1-9]' 'áo thun nam' $true
Test-ShopChat 'Đầm nào đang giảm giá?' 'Đầm' '' $true 0 $false
Test-ShopChat 'Phí ship và đổi trả' '7 ngày'
Test-ShopChat 'Nam 1m72 65kg' 'size'
