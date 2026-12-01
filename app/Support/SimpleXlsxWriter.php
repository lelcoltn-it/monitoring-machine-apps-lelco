<?php

declare(strict_types=1);

namespace App\Support;

use RuntimeException;
use ZipArchive;

/**
 * Generator file Excel (.xlsx / OOXML) multi-sheet ringan tanpa dependensi eksternal.
 * Menggunakan ZipArchive bawaan PHP (ext-zip).
 */
class SimpleXlsxWriter
{
    /**
     * @var array<int, array{name: string, headers: array<int, string>, rows: array<int, array<int, mixed>>}>
     */
    private array $sheets = [];

    /**
     * @param  array<int, string>  $headers
     * @param  array<int, array<int, mixed>>  $rows
     * @param  array<int, array{0: int, 1: int, 2: string}>  $images  [indeks baris data (0 = baris pertama data), indeks kolom, path file jpg/png]
     */
    public function addSheet(string $name, array $headers, array $rows, array $images = []): self
    {
        // Nama sheet Excel maksimal 31 karakter dan tidak boleh mengandung : \ / ? * [ ]
        $cleanName = preg_replace('/[:\\\\\/?*\[\]]/', ' ', $name) ?: 'Sheet';
        $cleanName = mb_substr(trim($cleanName), 0, 31);

        $this->sheets[] = [
            'name' => $cleanName,
            'headers' => array_values($headers),
            'rows' => array_values($rows),
            'images' => $this->layoutImages($images),
        ];

        return $this;
    }

    /**
     * Tulis workbook ke file sementara dan kembalikan path absolutnya.
     */
    public function writeToTempFile(): string
    {
        if (! class_exists(ZipArchive::class)) {
            throw new RuntimeException('Ekstensi PHP zip (ZipArchive) tidak tersedia.');
        }

        $tmpPath = tempnam(sys_get_temp_dir(), 'lelco_xlsx_');
        if ($tmpPath === false) {
            throw new RuntimeException('Gagal membuat file sementara untuk export Excel.');
        }

        $zip = new ZipArchive();
        if ($zip->open($tmpPath, ZipArchive::OVERWRITE) !== true) {
            @unlink($tmpPath);
            throw new RuntimeException('Gagal membuka arsip XLSX.');
        }

        $zip->addFromString('[Content_Types].xml', $this->buildContentTypesXml());
        $zip->addFromString('_rels/.rels', $this->buildRootRelsXml());
        $zip->addFromString('xl/workbook.xml', $this->buildWorkbookXml());
        $zip->addFromString('xl/_rels/workbook.xml.rels', $this->buildWorkbookRelsXml());
        $zip->addFromString('xl/styles.xml', $this->buildStylesXml());

        foreach ($this->sheets as $index => $sheet) {
            $sheetNum = $index + 1;
            $zip->addFromString(
                "xl/worksheets/sheet{$sheetNum}.xml",
                $this->buildWorksheetXml($sheet['headers'], $sheet['rows'], $sheet['images'])
            );
            if ($sheet['images']['items'] !== []) {
                $zip->addFromString("xl/worksheets/_rels/sheet{$sheetNum}.xml.rels",
                    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                    . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                    . '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing' . $sheetNum . '.xml"/>'
                    . '</Relationships>');
                $zip->addFromString("xl/drawings/drawing{$sheetNum}.xml", $this->buildDrawingXml($sheet['images']['items']));
                $zip->addFromString("xl/drawings/_rels/drawing{$sheetNum}.xml.rels", $this->buildDrawingRelsXml($sheet['images']['items'], $sheetNum));
                foreach ($sheet['images']['items'] as $i => $img) {
                    $zip->addFile($img['path'], "xl/media/s{$sheetNum}_img" . ($i + 1) . '.' . $img['ext']);
                }
            }
        }

        $zip->close();

        return $tmpPath;
    }

    private function buildContentTypesXml(): string
    {
        $overrides = '';
        foreach ($this->sheets as $index => $_) {
            $num = $index + 1;
            $overrides .= '<Override PartName="/xl/worksheets/sheet' . $num . '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
            if ($this->sheets[$index]['images']['items'] !== []) {
                $overrides .= '<Override PartName="/xl/drawings/drawing' . $num . '.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>';
            }
        }

        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            . '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            . '<Default Extension="xml" ContentType="application/xml"/>'
            . '<Default Extension="png" ContentType="image/png"/>'
            . '<Default Extension="jpg" ContentType="image/jpeg"/>'
            . '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            . '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
            . $overrides
            . '</Types>';
    }

    private function buildRootRelsXml(): string
    {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            . '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
            . '</Relationships>';
    }

    private function buildWorkbookXml(): string
    {
        $sheetsXml = '';
        foreach ($this->sheets as $index => $sheet) {
            $num = $index + 1;
            $name = $this->escapeXml($sheet['name']);
            $sheetsXml .= '<sheet name="' . $name . '" sheetId="' . $num . '" r:id="rId' . $num . '"/>';
        }

        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
            . 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            . '<sheets>' . $sheetsXml . '</sheets>'
            . '</workbook>';
    }

    private function buildWorkbookRelsXml(): string
    {
        $rels = '';
        foreach ($this->sheets as $index => $_) {
            $num = $index + 1;
            $rels .= '<Relationship Id="rId' . $num . '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' . $num . '.xml"/>';
        }
        $styleRid = count($this->sheets) + 1;
        $rels .= '<Relationship Id="rId' . $styleRid . '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>';

        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            . $rels
            . '</Relationships>';
    }

    /**
     * Style 0 = default, Style 1 = header bold putih di atas background slate gelap (#0F172A).
     */
    private function buildStylesXml(): string
    {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            . '<fonts count="2">'
            . '<font><sz val="10"/><name val="Calibri"/></font>'
            . '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>'
            . '</fonts>'
            . '<fills count="3">'
            . '<fill><patternFill patternType="none"/></fill>'
            . '<fill><patternFill patternType="gray125"/></fill>'
            . '<fill><patternFill patternType="solid"><fgColor rgb="FF0F172A"/><bgColor indexed="64"/></patternFill></fill>'
            . '</fills>'
            . '<borders count="2">'
            . '<border><left/><right/><top/><bottom/><diagonal/></border>'
            . '<border>'
            . '<left style="thin"><color rgb="FFE2E8F0"/></left>'
            . '<right style="thin"><color rgb="FFE2E8F0"/></right>'
            . '<top style="thin"><color rgb="FFE2E8F0"/></top>'
            . '<bottom style="thin"><color rgb="FFE2E8F0"/></bottom>'
            . '<diagonal/>'
            . '</border>'
            . '</borders>'
            . '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
            . '<cellXfs count="2">'
            . '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'
            . '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>'
            . '</cellXfs>'
            . '</styleSheet>';
    }

    /**
     * @param  array<int, string>  $headers
     * @param  array<int, array<int, mixed>>  $rows
     */
    private function buildWorksheetXml(array $headers, array $rows, array $images = ['items' => [], 'rowHeights' => [], 'colWidths' => []]): string
    {
        $colWidths = [];
        foreach ($headers as $cIdx => $h) {
            $colWidths[$cIdx] = max(12, min(42, mb_strlen($h) + 5));
        }

        $sheetData = '<row r="1" ht="24" customHeight="1">';
        foreach ($headers as $cIdx => $h) {
            $ref = $this->colLetter($cIdx) . '1';
            $sheetData .= '<c r="' . $ref . '" t="inlineStr" s="1"><is><t>' . $this->escapeXml($h) . '</t></is></c>';
        }
        $sheetData .= '</row>';

        foreach ($rows as $rIdx => $row) {
            $rowNum = $rIdx + 2;
            $ht = $images['rowHeights'][$rIdx] ?? null;
            $sheetData .= '<row r="' . $rowNum . '"' . ($ht ? ' ht="' . $ht . '" customHeight="1"' : '') . '>';
            foreach ($headers as $cIdx => $_) {
                $val = $row[$cIdx] ?? '';
                $ref = $this->colLetter($cIdx) . $rowNum;

                if (is_int($val) || is_float($val)) {
                    $strLen = strlen((string) $val) + 3;
                    $colWidths[$cIdx] = max($colWidths[$cIdx], min(42, $strLen));
                    $sheetData .= '<c r="' . $ref . '" s="0"><v>' . $val . '</v></c>';
                } else {
                    $text = (string) $val;
                    $colWidths[$cIdx] = max($colWidths[$cIdx], min(45, mb_strlen($text) + 4));
                    $sheetData .= '<c r="' . $ref . '" t="inlineStr" s="0"><is><t xml:space="preserve">' . $this->escapeXml($text) . '</t></is></c>';
                }
            }
            $sheetData .= '</row>';
        }

        foreach ($images['colWidths'] as $cIdx => $w) {
            $colWidths[$cIdx] = max($colWidths[$cIdx] ?? 0, $w);
        }

        $colsXml = '<cols>';
        foreach ($colWidths as $cIdx => $width) {
            $colNum = $cIdx + 1;
            $colsXml .= '<col min="' . $colNum . '" max="' . $colNum . '" width="' . $width . '" customWidth="1"/>';
        }
        $colsXml .= '</cols>';

        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            . '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
            . $colsXml
            . '<sheetData>' . $sheetData . '</sheetData>'
            . ($images['items'] !== [] ? '<drawing r:id="rId1"/>' : '')
            . '</worksheet>';
    }

    private const IMG_MAX_W = 140; // px
    private const IMG_MAX_H = 105; // px
    private const IMG_GAP = 6;     // px

    /**
     * Hitung ukuran & posisi tiap gambar (berjajar ke kanan di sel yang sama), tinggi baris, dan lebar kolom.
     * Hanya jpg/png yang didukung Excel; file lain / tidak terbaca dilewati.
     *
     * @return array{items: array<int, array<string, mixed>>, rowHeights: array<int, float>, colWidths: array<int, float>}
     */
    private function layoutImages(array $images): array
    {
        $items = [];
        $rowPx = [];
        $colPx = [];
        $cursor = [];

        foreach ($images as [$row, $col, $path]) {
            $ext = strtolower(pathinfo((string) $path, PATHINFO_EXTENSION));
            if (! in_array($ext, ['jpg', 'jpeg', 'png'], true) || ! is_file($path)) {
                continue;
            }
            $size = @getimagesize($path);
            if (! $size || $size[0] < 1 || $size[1] < 1) {
                continue;
            }
            $scale = min(self::IMG_MAX_W / $size[0], self::IMG_MAX_H / $size[1], 1);
            $w = max(1, (int) round($size[0] * $scale));
            $h = max(1, (int) round($size[1] * $scale));

            $key = $row . ':' . $col;
            $x = $cursor[$key] ?? 4;
            $cursor[$key] = $x + $w + self::IMG_GAP;

            $items[] = ['row' => $row, 'col' => $col, 'x' => $x, 'w' => $w, 'h' => $h, 'path' => $path, 'ext' => $ext === 'jpeg' ? 'jpg' : $ext];
            $rowPx[$row] = max($rowPx[$row] ?? 0, $h + 8);
            $colPx[$col] = max($colPx[$col] ?? 0, $cursor[$key]);
        }

        return [
            'items' => $items,
            'rowHeights' => array_map(fn ($px) => round($px * 0.75, 2), $rowPx),
            'colWidths' => array_map(fn ($px) => round($px / 7, 2), $colPx),
        ];
    }

    private function buildDrawingXml(array $items): string
    {
        $anchors = '';
        foreach ($items as $i => $img) {
            $id = $i + 1;
            $anchors .= '<xdr:oneCellAnchor>'
                . '<xdr:from><xdr:col>' . $img['col'] . '</xdr:col><xdr:colOff>' . ($img['x'] * 9525) . '</xdr:colOff>'
                . '<xdr:row>' . ($img['row'] + 1) . '</xdr:row><xdr:rowOff>' . (4 * 9525) . '</xdr:rowOff></xdr:from>'
                . '<xdr:ext cx="' . ($img['w'] * 9525) . '" cy="' . ($img['h'] * 9525) . '"/>'
                . '<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="' . ($id + 1) . '" name="Foto ' . $id . '"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>'
                . '<xdr:blipFill><a:blip r:embed="rId' . $id . '"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>'
                . '<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' . ($img['w'] * 9525) . '" cy="' . ($img['h'] * 9525) . '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic>'
                . '<xdr:clientData/></xdr:oneCellAnchor>';
        }

        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" '
            . 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
            . 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            . $anchors . '</xdr:wsDr>';
    }

    private function buildDrawingRelsXml(array $items, int $sheetNum): string
    {
        $rels = '';
        foreach ($items as $i => $img) {
            $id = $i + 1;
            $rels .= '<Relationship Id="rId' . $id . '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/s' . $sheetNum . '_img' . $id . '.' . $img['ext'] . '"/>';
        }

        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' . $rels . '</Relationships>';
    }

    private function colLetter(int $index): string
    {
        $letter = '';
        $n = $index + 1;
        while ($n > 0) {
            $mod = ($n - 1) % 26;
            $letter = chr(65 + $mod) . $letter;
            $n = intdiv($n - 1, 26);
        }

        return $letter;
    }

    private function escapeXml(string $value): string
    {
        // Hapus karakter kontrol ilegal XML 1.0
        $clean = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $value) ?? '';

        return htmlspecialchars($clean, ENT_XML1 | ENT_QUOTES, 'UTF-8');
    }
}
