#!/usr/bin/env python3
"""Generate the deterministic three-page HiHol trade automation case (public/case_trade_automation_hihol.pdf).

Texts repeat app/lib/tradeHomeData.ts (TRADE_CASE, TRADE_STEPS, TRADE_ONE_OFF,
TRADE_RETAINER); tests/trade-home.test.mjs checks the figures and prices match.
The case wording is agreed with the client it describes: change it only with
that client's consent.

Needs reportlab. Run: python3 scripts/generate_trade_case_pdf.py [--check]
"""

from __future__ import annotations

import argparse
import html
import re
import sys
from io import BytesIO
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "public" / "case_trade_automation_hihol.pdf"
EXPECTED_PAGES = 3

BG = colors.HexColor("#F4F7F2")
SURFACE = colors.white
SURFACE_2 = colors.HexColor("#EAF0EB")
INK = colors.HexColor("#12211A")
MUTED = colors.HexColor("#56645D")
ACCENT = colors.HexColor("#2BAF69")
ACCENT_STRONG = colors.HexColor("#218A53")
BORDER = colors.HexColor("#D6E0D8")

CLIENT = "Торговая группа: закупка за рубежом, несколько юрлиц, продажи на маркетплейсах, более 20 тыс. заказов в месяц"
FIGURES = [
    ("29,5 тыс.", "счетов разобрано в ноябре"),
    ("32,0%", "готовых к учёту счетов подтвердил робот 1–17 декабря"),
    ("62,9%", "закупочных транзакций выполнил робот 1–17 декабря"),
]
TASK = (
    "Счета поставщиков сверялись с заказами вручную, а заказы поставщикам размещались руками: "
    "объём закупки рос только вместе со штатом. Нужно было убрать ручную сверку и перевести "
    "закупку в автоматический режим, оставив человеку только спорные случаи."
)
DONE = [
    ("Обработка счетов", "Сбор счетов, распознавание, сверка позиций, доставки, скидки и итога с заказом. Спорные случаи уходят оператору."),
    ("Автозакупка", "Робот размещает заказы у поставщиков без участия человека, если заказ проходит проверки; остальные заказы остаются менеджеру."),
    ("Роль", "Основной разработчик обеих систем в 2026 году — от кода до выкладки в работу. Название компании не раскрывается по договорённости с ней."),
]
NOTE = "Доля автоматических закупочных транзакций выросла с 28,3% в сентябре до 54,3% в ноябре 2026 года. За сопоставимые периоды 1–17 ноября и 1–17 декабря рост составил 8,6 п. п. (с 54,3% до 62,9%). Среди готовых к учёту счетов система подтвердила автоматически 24,2% в ноябре и 32,0% за 1–17 декабря."
STEPS = [
    ("Разбор процесса", "Бесплатно", "30 минут", "Находим ручные операции и определяем, что измерить для оценки экономии."),
    ("Пилот на одном процессе", "60–90 тыс. ₽", "2 недели", "Согласуем цену и критерии приёмки. Аванс 50%. Проверяем на ваших данных."),
    ("Постоянная разработка", "150–200 тыс. ₽/мес", "помесячно, минимум 3 месяца", "Каждый месяц — следующий процесс или доработка сделанного; сбои разбираю я."),
]
ONE_OFF = "Если постоянная работа не нужна — разовый проект на один процесс: 120–180 тыс. ₽, цена фиксируется до старта."
RETAINER = [
    "каждый месяц — следующий процесс в работу или доработка сделанного",
    "приоритеты на месяц согласуем с вами",
    "отчёт раз в месяц — в ваших цифрах: сэкономленные часы, ошибки, доля автоматической обработки",
    "реакция на сбой — в течение рабочего дня, срок исправления согласуем отдельно",
    "код и доступы остаются у вас",
    "после первых 3 месяцев можно выйти с уведомлением за 30 дней",
]
CONTACT = "Telegram: @dmitry_hihol · hihol.ru · hihol.dmitry@ya.ru"


def find_font(*names: str) -> Path:
    roots = (
        Path("C:/Windows/Fonts"),
        Path("/mnt/c/Windows/Fonts"),
        Path("/usr/share/fonts/truetype/dejavu"),
        Path("/usr/share/fonts/truetype/liberation2"),
    )
    for root in roots:
        for name in names:
            candidate = root / name
            if candidate.exists():
                return candidate
    raise FileNotFoundError(f"Не найден шрифт: {', '.join(names)}")


def register_fonts() -> None:
    regular = find_font("DejaVuSans.ttf", "arial.ttf", "LiberationSans-Regular.ttf")
    bold = find_font("DejaVuSans-Bold.ttf", "arialbd.ttf", "LiberationSans-Bold.ttf")
    pdfmetrics.registerFont(TTFont("HiHol", str(regular)))
    pdfmetrics.registerFont(TTFont("HiHol-Bold", str(bold)))
    pdfmetrics.registerFontFamily("HiHol", normal="HiHol", bold="HiHol-Bold")


def esc(value: str) -> str:
    return html.escape(value, quote=True)


def make_styles() -> dict[str, ParagraphStyle]:
    base = getSampleStyleSheet()
    return {
        "title": ParagraphStyle("Title", parent=base["Title"], fontName="HiHol-Bold", fontSize=22, leading=27, textColor=INK, alignment=TA_LEFT),
        "h1": ParagraphStyle("H1", parent=base["Heading1"], fontName="HiHol-Bold", fontSize=16, leading=20, textColor=INK, spaceAfter=3),
        "h2": ParagraphStyle("H2", parent=base["Heading2"], fontName="HiHol-Bold", fontSize=11, leading=14, textColor=ACCENT_STRONG),
        "body": ParagraphStyle("Body", parent=base["BodyText"], fontName="HiHol", fontSize=9.4, leading=13, textColor=INK, spaceAfter=3),
        "small": ParagraphStyle("Small", parent=base["BodyText"], fontName="HiHol", fontSize=7.8, leading=10, textColor=MUTED),
        "label": ParagraphStyle("Label", parent=base["BodyText"], fontName="HiHol-Bold", fontSize=7.4, leading=9, textColor=ACCENT_STRONG),
        "figure": ParagraphStyle("Figure", parent=base["BodyText"], fontName="HiHol-Bold", fontSize=17, leading=21, textColor=ACCENT_STRONG),
        "price": ParagraphStyle("Price", parent=base["BodyText"], fontName="HiHol-Bold", fontSize=12, leading=15, textColor=INK),
    }


def draw_page(canvas, doc) -> None:
    width, height = A4
    canvas.saveState()
    canvas.setFillColor(BG)
    canvas.rect(0, 0, width, height, stroke=0, fill=1)
    canvas.setStrokeColor(BORDER)
    canvas.line(18 * mm, 14 * mm, width - 18 * mm, 14 * mm)
    canvas.setFont("HiHol", 7.4)
    canvas.setFillColor(MUTED)
    canvas.drawString(18 * mm, 9.5 * mm, "HIHOL.RU - АВТОМАТИЗАЦИЯ ЗАКУПОК И УЧЁТА ДЛЯ ТОРГОВЫХ КОМПАНИЙ")
    canvas.drawRightString(width - 18 * mm, 9.5 * mm, f"{doc.page} / {EXPECTED_PAGES}")
    canvas.restoreState()


def boxed(rows: list[list], col_widths: list[float], header_col: bool = False) -> Table:
    table = Table(rows, colWidths=col_widths)
    commands = [
        ("BACKGROUND", (0, 0), (-1, -1), SURFACE),
        ("GRID", (0, 0), (-1, -1), 0.55, BORDER),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 3 * mm),
        ("RIGHTPADDING", (0, 0), (-1, -1), 3 * mm),
        ("TOPPADDING", (0, 0), (-1, -1), 2.6 * mm),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2.6 * mm),
    ]
    if header_col:
        commands.append(("BACKGROUND", (0, 0), (0, -1), SURFACE_2))
    table.setStyle(TableStyle(commands))
    return table


def case_page(styles) -> list:
    figures = boxed(
        [[[Paragraph(esc(value), styles["figure"]), Paragraph(esc(label), styles["body"])] for value, label in FIGURES]],
        [54.6 * mm] * 3,
    )
    done = boxed(
        [[Paragraph(esc(name).upper(), styles["label"]), Paragraph(esc(text), styles["body"])] for name, text in DONE],
        [36 * mm, 128 * mm],
        header_col=True,
    )
    return [
        Spacer(1, 8 * mm),
        Paragraph("КЕЙС", styles["label"]),
        Spacer(1, 3 * mm),
        Paragraph("Автоматизация закупок и учёта в торговой группе", styles["title"]),
        Spacer(1, 4 * mm),
        Paragraph(esc(CLIENT), styles["h2"]),
        Spacer(1, 7 * mm),
        Paragraph("Задача", styles["h1"]),
        Paragraph(esc(TASK), styles["body"]),
        Spacer(1, 5 * mm),
        Paragraph("Что сделано", styles["h1"]),
        Spacer(1, 2 * mm),
        done,
        Spacer(1, 7 * mm),
        Paragraph("Цифры", styles["h1"]),
        Spacer(1, 2 * mm),
        figures,
        Spacer(1, 3 * mm),
        Paragraph(esc(NOTE), styles["small"]),
    ]


def implementation_page(styles) -> list:
    checks = [
        ("01   Получение", "Система собирает счета из почты и кабинетов поставщиков."),
        ("02   Извлечение", "Языковая модель извлекает позиции, суммы, стоимость доставки и скидки."),
        ("03   Сверка", "Код сопоставляет данные с заказом в CRM и проверяет арифметику."),
    ]
    routing = [
        ("Проверки пройдены", "Система подтверждает счёт автоматически."),
        ("Есть расхождения", "Оператор проверяет спорные позиции и принимает решение."),
    ]
    return [
        Paragraph("ВНЕДРЕНИЕ   /   СЧЕТА ПОСТАВЩИКОВ", styles["label"]),
        Spacer(1, 3 * mm),
        Paragraph("Как счёт проходит проверку", styles["title"]),
        Spacer(1, 4 * mm),
        Paragraph("Дмитрий Хихол · Инженер по внедрению ИИ · Forward Deployed Engineer", styles["h2"]),
        Paragraph("Вместе с закупщиками и финансовым отделом разбираю обычные операции и исключения. Сам проектирую систему, пишу код, подключаю CRM и отвечаю за запуск и эксплуатацию.", styles["body"]),
        Spacer(1, 6 * mm),
        boxed([[Paragraph(title, styles["label"]), Paragraph(detail, styles["body"])]
               for title, detail in checks], [42 * mm, 122 * mm], header_col=True),
        Spacer(1, 4 * mm),
        Paragraph("Кто принимает решение", styles["h1"]),
        boxed([[[Paragraph(title, styles["h2"]), Paragraph(detail, styles["body"])]
                for title, detail in routing]], [82 * mm] * 2),
        Spacer(1, 6 * mm),
        Paragraph("Что показывают цифры", styles["h1"]),
        Paragraph("Разбор означает, что система извлекла данные счёта. Для подтверждения нужны ещё сверка с заказом и проверка сумм. Поэтому долю подтверждений считаем только среди счетов, готовых к передаче в учёт.", styles["body"]),
        Spacer(1, 4 * mm),
        Paragraph("Как проверяю эффект пилота", styles["h1"]),
        Paragraph("До старта фиксируем время и стоимость операции, ошибки и условия приёмки. Через 14 дней после запуска проверяем использование с сотрудниками. Сравниваем сопоставимые операции, учитываем ручные исправления и расходы на ИИ.", styles["body"]),
        Paragraph("Доля автоматизации показывает объём работы системы. Для расчёта экономии нужны отдельные замеры времени и затрат.", styles["small"]),
    ]


def offer_page(styles) -> list:
    steps = boxed(
        [
            [
                Paragraph(f"ШАГ {index + 1}<br/><b>{esc(name)}</b>", styles["body"]),
                [Paragraph(esc(price), styles["price"]), Paragraph(esc(terms), styles["small"])],
                Paragraph(esc(text), styles["body"]),
            ]
            for index, (name, price, terms, text) in enumerate(STEPS)
        ],
        [43 * mm, 50 * mm, 71 * mm],
        header_col=True,
    )
    retainer = boxed([[Paragraph("✓ " + esc(item), styles["body"])] for item in RETAINER], [164 * mm])
    return [
        Paragraph("КАК РАБОТАЕМ", styles["label"]),
        Spacer(1, 3 * mm),
        Paragraph("Разбор процесса → пилот → постоянная разработка", styles["title"]),
        Spacer(1, 6 * mm),
        steps,
        Spacer(1, 3 * mm),
        Paragraph("Если объём работ неясен, отдельно согласуем платную диагностику.", styles["body"]),
        Paragraph(esc(ONE_OFF), styles["body"]),
        Spacer(1, 7 * mm),
        Paragraph("Что входит в постоянную разработку", styles["h1"]),
        Spacer(1, 2 * mm),
        retainer,
        Spacer(1, 9 * mm),
        Paragraph("Начнём с разбора процесса", styles["h1"]),
        Paragraph("30 минут, бесплатно. Напишите, какой процесс отнимает больше всего времени, — предложу время для созвона.", styles["body"]),
        Spacer(1, 2 * mm),
        Paragraph(esc(CONTACT), styles["price"]),
        Spacer(1, 2 * mm),
        Paragraph("Дмитрий Хихол · самозанятый, НПД · договор, NDA и чек — по проекту", styles["small"]),
    ]


def generate_pdf() -> bytes:
    register_fonts()
    styles = make_styles()
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=23 * mm,
        rightMargin=23 * mm,
        topMargin=20 * mm,
        bottomMargin=20 * mm,
        title="HiHol - кейс: автоматизация закупок и учёта в торговой группе",
        author="Дмитрий Хихол",
        subject="Кейс и условия работы, 3 страницы",
        creator="HiHol deterministic trade case generator",
        invariant=1,
        pageCompression=1,
    )
    doc.build([*case_page(styles), PageBreak(), *implementation_page(styles), PageBreak(), *offer_page(styles)], onFirstPage=draw_page, onLaterPages=draw_page)
    pdf = buffer.getvalue()
    pages = len(re.findall(rb"/Type\s*/Page\b", pdf))
    if pages != EXPECTED_PAGES:
        raise RuntimeError(f"EXPECTED_{EXPECTED_PAGES}_PAGES_GOT_{pages}")
    return pdf


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Fail if the committed PDF is stale")
    args = parser.parse_args()
    pdf = generate_pdf()
    if args.check:
        if not OUTPUT.exists() or OUTPUT.read_bytes() != pdf:
            print(f"STALE_PDF: {OUTPUT}", file=sys.stderr)
            return 1
        print(f"CASE_PDF_OK pages={EXPECTED_PAGES} bytes={len(pdf)}")
        return 0
    OUTPUT.write_bytes(pdf)
    print(f"wrote {OUTPUT.relative_to(ROOT)} ({len(pdf)} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
