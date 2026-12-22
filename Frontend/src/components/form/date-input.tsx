import { Popover } from '@base-ui/react/popover'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { useRef, useState, type Ref } from 'react'
import { DayPicker } from 'react-day-picker'
import { enUS } from 'react-day-picker/locale/en-US'
import { ko } from 'react-day-picker/locale/ko'
import { zhCN } from 'react-day-picker/locale/zh-CN'
import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { kstDate } from '@/lib/format'
import { cn } from '@/lib/utils'

const LOCALES: Record<string, typeof ko> = { ko, en: enUS, zh: zhCN }

// 값은 'YYYY-MM-DD' 문자열. 달력과 주고받을 때만 브라우저 현지 자정 Date로 바꾼다 (UTC로 읽으면 날짜가 밀린다)
const toDate = (v: string) => new Date(`${v}T00:00`)
const toValue = (d: Date) => d.toLocaleDateString('sv-SE')

type Props = {
  value: string
  onChange: (v: string) => void
  label: string
  /** 비었을 때 보이는 글자. 없으면 '날짜 선택' */
  placeholder?: string
  id?: string
  /** 고를 수 있는 첫날과 마지막 날 'YYYY-MM-DD' */
  min?: string
  max?: string
  /** 비울 수 있는 칸이면 '지우기'를 보여 준다 */
  clearable?: boolean
  invalid?: boolean
  className?: string
  onBlur?: () => void
  ref?: Ref<HTMLButtonElement>
}

/** 달력에서 고르는 날짜 칸 */
export function DateInput({ value, onChange, label, placeholder, min, max, clearable, invalid, className, ...trigger }: Props) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const popup = useRef<HTMLDivElement>(null)
  const today = kstDate()
  const blocked = (v: string) => (!!min && v < min) || (!!max && v > max)
  const text = value.replaceAll('-', '.')
  const pick = (v: string) => {
    onChange(v)
    setOpen(false)
  }
  return (
    // 열려 있는 동안 버튼 옆에 포커스용 span이 끼어들어, 감싸지 않으면 space-y 간격이 생겨 아래 내용이 밀린다
    <div className={cn('w-full min-w-0', className)}>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger
          {...trigger}
          aria-label={`${label} ${text || t('common.pickDate')}`}
          aria-invalid={invalid}
          className="flex h-10 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-input bg-card px-3 text-sm font-normal text-foreground tabular-nums transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-input/30 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40"
        >
          {text || <span className="truncate text-muted-foreground">{placeholder ?? t('common.pickDate')}</span>}
          <CalendarDays className="size-4 shrink-0 text-muted-foreground" />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner sideOffset={6} align="start" className="isolate z-50">
            <Popover.Popup
              ref={popup}
              aria-label={label}
              // 열리면 고른 날(없으면 오늘)에서 시작해 화살표 키로 움직인다
              initialFocus={() => popup.current?.querySelector<HTMLElement>('td button[tabindex="0"]') ?? true}
              className="rounded-xl bg-popover p-3 text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-none"
            >
              <DayPicker
                mode="single"
                required
                showOutsideDays
                fixedWeeks
                locale={LOCALES[i18n.language] ?? ko}
                today={toDate(today)}
                defaultMonth={toDate(value || (blocked(today) ? (min && today < min ? min : max!) : today))}
                selected={value ? toDate(value) : undefined}
                onSelect={(d) => pick(toValue(d))}
                disabled={(d) => blocked(toValue(d))}
                formatters={{ formatCaption: (d) => d.toLocaleDateString(i18n.language, { year: 'numeric', month: 'long' }) }}
                components={{ Chevron: ({ orientation }) => (orientation === 'left' ? <ChevronLeft className="size-4" /> : <ChevronRight className="size-4" />) }}
                classNames={{
                  months: 'relative',
                  nav: 'absolute inset-x-0 top-0 flex justify-between',
                  button_previous: 'grid size-9 place-items-center rounded-lg hover:bg-muted',
                  button_next: 'grid size-9 place-items-center rounded-lg hover:bg-muted',
                  month_caption: 'flex h-9 items-center justify-center text-sm font-bold',
                  month_grid: 'mt-1 border-collapse',
                  weekday: 'size-9 text-xs font-normal text-muted-foreground',
                  day: 'p-0 text-center text-sm tabular-nums',
                  day_button: 'size-9 rounded-lg outline-none enabled:hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed',
                  today: '[&>button]:font-bold [&>button]:underline [&>button]:underline-offset-4',
                  selected: '[&>button]:bg-primary! [&>button]:font-bold [&>button]:text-primary-foreground',
                  outside: 'text-muted-foreground',
                  disabled: 'opacity-30',
                }}
              />
              <div className="mt-2 flex justify-between border-t border-divider pt-2">
                <Button variant="ghost" size="sm" disabled={blocked(today)} onClick={() => pick(today)}>{t('common.today')}</Button>
                {clearable && <Button variant="ghost" size="sm" disabled={!value} onClick={() => pick('')}>{t('common.clear')}</Button>}
              </div>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </div>
  )
}

/** react-hook-form에 연결한 날짜 칸 */
export function FormDate<T extends FieldValues>({
  control,
  name,
  invalid,
  ...props
}: { control: Control<T>; name: FieldPath<T> } & Omit<Props, 'value' | 'onChange' | 'onBlur' | 'ref'>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { value, onChange, onBlur, ref }, fieldState }) => (
        <DateInput {...props} value={value || ''} onChange={onChange} onBlur={onBlur} ref={ref} invalid={invalid || !!fieldState.error} />
      )}
    />
  )
}
