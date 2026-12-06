import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Kanban, List } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import Pipeline from './Pipeline'
import Prospects from './Prospects'
import TrialCrmBanner from '@/components/trial/TrialCrmBanner'
import { useCrmAccess } from '@/hooks/useCrmAccess'

type View = 'kanban' | 'list'
const STORAGE_KEY = 'crm-view-mode'

export default function CRM() {
  const { t } = useTranslation()
  const [searchParams, setSearchParams] = useSearchParams()

  const initial: View = (() => {
    const fromUrl = searchParams.get('view')
    if (fromUrl === 'list' || fromUrl === 'kanban') return fromUrl
    if (typeof window !== 'undefined') {
      const stored = window.localStorage.getItem(STORAGE_KEY)
      if (stored === 'list' || stored === 'kanban') return stored
    }
    return 'kanban'
  })()

  const [view, setView] = useState<View>(initial)
  const access = useCrmAccess()

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, view)
    const current = searchParams.get('view')
    if (current !== view) {
      const next = new URLSearchParams(searchParams)
      next.set('view', view)
      setSearchParams(next, { replace: true })
    }
  }, [view])

  return (
    <div>
      <TrialCrmBanner />
      {access.isTrialAccount && access.isClosed ? null : (<>
      <div className="we-page-shell !pb-0 flex justify-end">
        <ToggleGroup
          className="we-crm-view"
          type="single"
          value={view}
          onValueChange={(v) => v && setView(v as View)}
          variant="outline"
          size="sm"
        >
          <ToggleGroupItem value="kanban" aria-label={t('crm.viewKanban')}>
            <Kanban className="h-4 w-4 mr-2" />
            {t('crm.viewKanban')}
          </ToggleGroupItem>
          <ToggleGroupItem value="list" aria-label={t('crm.viewList')}>
            <List className="h-4 w-4 mr-2" />
            {t('crm.viewList')}
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      {access.isReadonly
        ? <fieldset disabled className="min-w-0 opacity-80 [&_*]:!cursor-default">{view === 'kanban' ? <Pipeline /> : <Prospects />}</fieldset>
        : (view === 'kanban' ? <Pipeline /> : <Prospects />)}
      </>)}
    </div>
  )
}
