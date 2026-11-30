import { CelestialBodyData, MoonData, StarData, ConstellationData, CometData, SpacecraftData, SolarSystemData } from './SolarSystemData';
import { HISTORICAL_SPACE_EVENTS } from './CustomDatePicker';
import { i18n } from '../i18n/index';
import { EventBus } from './EventBus';
import { AudioNarrator } from './AudioNarrator';
import { svgIcon, SvgIconName } from './SvgIcons';

type ModalData = CelestialBodyData | MoonData | StarData | ConstellationData | CometData | SpacecraftData;

export interface CustomModalData {
    name: string;
    description: string;
    titleKey?: string;
    descKey?: string;
    titleIcon?: SvgIconName;
    hideAudioGuide?: boolean;
    images?: string[];
    imageUrl?: string;
    links?: any[];
    onAfterShow?: (modal: Modal) => void;
}

export interface ModalOptions {
    enableAudioGuide?: boolean;
    autoReRenderOnLanguageChange?: boolean;
    onHide?: () => void;
    contentId?: string;
    getSimDate?: () => Date | null | undefined;
}

function escapeAttr(val: string): string {
    return val
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

export class Modal {
    private static nextModalId = 0;

    container: HTMLElement;
    modalElement: HTMLElement;
    contentElement!: HTMLElement;
    tooltipElement: HTMLElement;
    public headerElement: HTMLElement | null = null;
    public titleElement: HTMLElement | null = null;
    private _audioNarrator: AudioNarrator | null = null;
    private audioGuideBtn: HTMLButtonElement | null = null;
    private closeBtn: HTMLButtonElement | null = null;
    private enableAudioGuide: boolean = true;
    private autoReRenderOnLanguageChange: boolean = true;
    private onHideCallback: (() => void) | null = null;
    private customContentId?: string;
    private getSimDate?: () => Date | null | undefined;
    public isOpen: boolean = false;
    public currentData: ModalData | CustomModalData | null = null;
    private unregisterI18n: (() => void) | null = null;
    private hideTooltipHandler: () => void;
    private previousFocusedElement: HTMLElement | null = null;

    public get audioNarrator(): AudioNarrator {
        if (!this._audioNarrator) {
            this._audioNarrator = new AudioNarrator();
        }
        return this._audioNarrator;
    }

    public set audioNarrator(val: AudioNarrator) {
        this._audioNarrator = val;
    }

    constructor(container: HTMLElement, options?: ModalOptions) {
        this.container = container;
        this.enableAudioGuide = options?.enableAudioGuide ?? true;
        this.autoReRenderOnLanguageChange = options?.autoReRenderOnLanguageChange ?? true;
        this.onHideCallback = options?.onHide ?? null;
        this.customContentId = options?.contentId;
        this.getSimDate = options?.getSimDate;
        this.modalElement = this.createModal();
        this.tooltipElement = this.createTooltipModal();

        // Listen for language changes to immediately re-render active modal
        this.unregisterI18n = i18n.onLanguageChange(() => {
            if (this.closeBtn) {
                this.closeBtn.setAttribute('aria-label', i18n.t('ui.close'));
                this.closeBtn.title = i18n.t('ui.close');
            }
            const wasSpeaking = this._audioNarrator ? this._audioNarrator.isSpeaking() : false;
            if (this.isOpen && this.currentData && this.autoReRenderOnLanguageChange) {
                this.show(this.currentData, wasSpeaking);
            } else {
                this.updateAudioGuideButtonLabel(wasSpeaking);
            }
        });

        // Hide tooltip when clicking anywhere else (handle touch and click)
        this.hideTooltipHandler = () => {
            if (this.tooltipElement.style.display === 'block') {
                this.tooltipElement.style.display = 'none';
            }
        };
        document.addEventListener('click', this.hideTooltipHandler);
        document.addEventListener('touchstart', this.hideTooltipHandler, { passive: true });
    }

    private createTooltipModal(): HTMLElement {
        const tooltip = document.createElement('div');
        tooltip.className = 'modal-tooltip';
        tooltip.setAttribute('role', 'tooltip');
        this.container.appendChild(tooltip);
        return tooltip;
    }

    private createModal(): HTMLElement {
        const modalId = ++Modal.nextModalId;
        const titleId = `dossier-modal-title-${modalId}`;

        const modal = document.createElement('div');
        modal.className = 'dossier-modal';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'false');
        modal.setAttribute('aria-labelledby', titleId);
        modal.style.display = 'none';

        // Drag handle for mobile bottom sheet
        const dragHandle = document.createElement('div');
        dragHandle.className = 'sheet-drag-handle modal-drag-handle';
        dragHandle.setAttribute('aria-hidden', 'true');
        modal.appendChild(dragHandle);

        let startY = 0;
        let currentY = 0;
        let isDragging = false;

        dragHandle.addEventListener('touchstart', (e: TouchEvent) => {
            if (e.touches.length > 0) {
                startY = e.touches[0].clientY;
                currentY = startY;
                isDragging = true;
            }
        }, { passive: true });

        dragHandle.addEventListener('touchmove', (e: TouchEvent) => {
            if (!isDragging || e.touches.length === 0) return;
            currentY = e.touches[0].clientY;
            const delta = currentY - startY;
            if (delta > 0) {
                modal.style.transform = `translateY(${delta}px)`;
            }
        }, { passive: true });

        const endDrag = () => {
            if (!isDragging) return;
            isDragging = false;
            const delta = currentY - startY;
            if (delta > 70) {
                this.hide();
            }
            modal.style.transform = '';
        };

        dragHandle.addEventListener('touchend', endDrag);
        dragHandle.addEventListener('touchcancel', endDrag);

        // Header containing object name and action buttons (Listen, Close)
        const header = document.createElement('div');
        header.className = 'modal-header';
        this.headerElement = header;

        const title = document.createElement('h2');
        title.className = 'modal-title';
        title.id = titleId;
        this.titleElement = title;
        header.appendChild(title);

        const actions = document.createElement('div');
        actions.className = 'modal-header-actions';

        // Audio Guide narration button
        if (this.enableAudioGuide) {
            const audioGuideBtn = document.createElement('button');
            audioGuideBtn.type = 'button';
            audioGuideBtn.className = 'modal-audio-guide-btn';
            this.audioGuideBtn = audioGuideBtn;
            this.updateAudioGuideButtonLabel(false);
            audioGuideBtn.onclick = () => {
                if (this.currentData) {
                    const desc = (this.contentElement.querySelector('.description')?.textContent) || this.currentData.description || '';
                    const titleText = (this.titleElement?.textContent) || (this.modalElement.querySelector('h2')?.textContent) || this.currentData.name || '';
                    const fullText = `${titleText}. ${desc}`;
                    const activeLang = i18n.currentLanguage || 'en';
                    const isSpeaking = this.audioNarrator.toggle(fullText, activeLang, () => {
                        this.updateAudioGuideButtonLabel(false);
                    });
                    this.updateAudioGuideButtonLabel(isSpeaking);
                }
            };
            actions.appendChild(audioGuideBtn);
        }

        // Close button
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'modal-close-btn';
        closeBtn.innerHTML = svgIcon('close');
        closeBtn.setAttribute('aria-label', i18n.t('ui.close'));
        closeBtn.title = i18n.t('ui.close');
        closeBtn.onclick = () => {
            this.hide();
        };
        actions.appendChild(closeBtn);
        this.closeBtn = closeBtn;

        header.appendChild(actions);
        modal.appendChild(header);

        // Content Container
        const content = document.createElement('div');
        content.className = 'modal-content';
        content.id = this.customContentId
            ?? (this.container.querySelector('#modal-content') ? `modal-content-${modalId}` : 'modal-content');
        this.contentElement = content;
        modal.appendChild(content);

        this.container.appendChild(modal);
        return modal;
    }

    private formatImageUrl(url: string): string {
        if (!url) return '';
        if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
            return url;
        }
        const base = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`;
        const cleanUrl = url.startsWith('/') ? url.slice(1) : url;
        return `${base}${cleanUrl}`;
    }

    private getGalleryHtml(data: ModalData | CustomModalData): string {
        if (data.images && data.images.length > 0) {
            return `
                <div class="gallery-container">
                    ${data.images.map((img: string, index: number) => `
                        <img src="${this.formatImageUrl(img)}" alt="${escapeAttr(data.name)} visual ${index + 1}" class="gallery-img" data-index="${index}" style="opacity: ${index === 0 ? 1 : 0};">
                    `).join('')}

                    ${data.images.length > 1 ? `
                        <button type="button" class="gallery-btn prev-btn" aria-label="${escapeAttr(i18n.t('modal.prevImageAria') || 'Previous image')}">❮</button>
                        <button type="button" class="gallery-btn next-btn" aria-label="${escapeAttr(i18n.t('modal.nextImageAria') || 'Next image')}">❯</button>
                    ` : ''}
                </div>
            `;
        } else if (data.imageUrl) {
            return `<div class="gallery-container"><img src="${this.formatImageUrl(data.imageUrl)}" alt="${escapeAttr(data.name)}" class="gallery-img" style="opacity: 1;"></div>`;
        }
        return '';
    }

    private getLinksHtml(data: ModalData | CustomModalData): string {
        if (data.links && data.links.length > 0) {
            const sortedLinks = [...data.links].sort((a, b) => a.title.localeCompare(b.title));
            return `
                <div class="modal-links-section">
                    <h4>${i18n.t('modal.resourcesHeader')}</h4>
                    <ul>
                        ${sortedLinks.map((link: any) => `
                            <li>
                                <a href="${escapeAttr(link.url)}" target="_blank" rel="noopener noreferrer">${link.title} ↗</a>
                            </li>
                        `).join('')}
                    </ul>
                </div>
            `;
        }
        return '';
    }

    private formatPeriodText(years: number): string {
        const yr = i18n.t('modal.periodUnits.year');
        const m = i18n.t('modal.periodUnits.month');
        const d = i18n.t('modal.periodUnits.day');

        if (years >= 1 || years === 0) {
            return `${i18n.formatNumber(years, { maximumFractionDigits: 2 })} ${yr}`;
        }

        const totalDays = years * 365.25;
        const months = Math.floor(totalDays / 30.4375);
        const days = Math.round(totalDays - (months * 30.4375));

        const parts = [];
        if (months > 0) {
            parts.push(`${i18n.formatNumber(months)}${m}`);
        }
        if (days > 0) {
            parts.push(`${i18n.formatNumber(days)}${d}`);
        }

        if (parts.length === 0) {
            return `${i18n.formatNumber(years, { maximumFractionDigits: 2 })} ${yr}`;
        }

        return `${parts.join(' ')}`;
    }

    private formatRadius(displayRadius: number): { value: string; subValue: string } {
        const km = displayRadius * 6371;
        let valueStr: string;

        if (km >= 1000) {
            valueStr = `${i18n.formatNumber(Math.round(km))} km`;
        } else if (km >= 10) {
            valueStr = `${i18n.formatNumber(km, { minimumFractionDigits: 0, maximumFractionDigits: 1 })} km`;
        } else if (km >= 1) {
            valueStr = `${i18n.formatNumber(km, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;
        } else {
            valueStr = `${i18n.formatNumber(km, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km`;
        }

        const earthName = i18n.t('bodies.Earth.name');
        let ratioStr: string;
        if (displayRadius >= 100) {
            ratioStr = `${i18n.formatNumber(displayRadius, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} × ${earthName}`;
        } else if (displayRadius === 1) {
            ratioStr = `${i18n.formatNumber(1, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} × ${earthName}`;
        } else if (displayRadius >= 0.05) {
            ratioStr = `${i18n.formatNumber(displayRadius, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} × ${earthName}`;
        } else if (displayRadius < 0.005) {
            ratioStr = `< ${i18n.formatNumber(0.01, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} × ${earthName}`;
        } else {
            ratioStr = `${i18n.formatNumber(displayRadius, { minimumFractionDigits: 3, maximumFractionDigits: 3 })} × ${earthName}`;
        }

        return { value: valueStr, subValue: ratioStr };
    }

    private static isSameUtcDate(a: Date, b: Date): boolean {
        if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return false;
        return (
            a.getUTCFullYear() === b.getUTCFullYear() &&
            a.getUTCMonth() === b.getUTCMonth() &&
            a.getUTCDate() === b.getUTCDate()
        );
    }

    private static formatLaunchDateLabel(launchDateStr: string): string {
        const parsed = new Date(launchDateStr);
        if (Number.isNaN(parsed.getTime())) return launchDateStr;
        const yyyy = String(parsed.getUTCFullYear()).padStart(4, '0');
        const mm = String(parsed.getUTCMonth() + 1).padStart(2, '0');
        const dd = String(parsed.getUTCDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
    }

    private shouldShowLaunchDateButton(data: ModalData | CustomModalData, simDateOverride?: Date | null): boolean {
        if (!('launchDate' in data) || !data.launchDate) return false;
        const launchDateObj = new Date(data.launchDate);
        if (Number.isNaN(launchDateObj.getTime())) return false;

        const currentSimDate = simDateOverride !== undefined ? simDateOverride : this.getSimDate?.();
        if (currentSimDate instanceof Date && !Number.isNaN(currentSimDate.getTime())) {
            if (Modal.isSameUtcDate(currentSimDate, launchDateObj)) {
                return false;
            }

            // Hide when already viewing a Historical Space Mission milestone date for this spacecraft (e.g. Apollo 11 Moon Landing on 1969-07-20)
            if (HISTORICAL_SPACE_EVENTS.some(evt => evt.target === data.name && Modal.isSameUtcDate(currentSimDate, evt.date))) {
                return false;
            }

            // For short crewed flights (<= 14 days, such as Apollo 11's 1969-07-16 to 1969-07-24 mission),
            // treat any UTC day during the active mission window as already viewing that mission.
            if ('endDate' in data && data.endDate) {
                const endDateObj = new Date(data.endDate);
                if (!Number.isNaN(endDateObj.getTime()) && (endDateObj.getTime() - launchDateObj.getTime() <= 14 * 86_400_000)) {
                    const launchUtcDayStart = Date.UTC(launchDateObj.getUTCFullYear(), launchDateObj.getUTCMonth(), launchDateObj.getUTCDate());
                    const endUtcDayEnd = Date.UTC(endDateObj.getUTCFullYear(), endDateObj.getUTCMonth(), endDateObj.getUTCDate(), 23, 59, 59, 999);
                    const curMs = currentSimDate.getTime();
                    if (curMs >= launchUtcDayStart && curMs <= endUtcDayEnd) {
                        return false;
                    }
                }
            }
        }
        return true;
    }

    private createLaunchDateButtonHtml(launchDate: string): string {
        const formatted = Modal.formatLaunchDateLabel(launchDate);
        return `<button type="button" class="jump-to-date-btn" data-date="${escapeAttr(launchDate)}">${i18n.t('ui.jumpToDate', { date: formatted })}</button>`;
    }

    private getMissionStatusNotice(
        data: ModalData | CustomModalData,
        simDateOverride?: Date | null
    ): { kind: 'ended' | 'prelaunch'; text: string } | null {
        const currentSimDate = simDateOverride !== undefined ? simDateOverride : this.getSimDate?.();
        if (!(currentSimDate instanceof Date) || Number.isNaN(currentSimDate.getTime())) return null;
        const curMs = currentSimDate.getTime();

        if ('endDate' in data && data.endDate) {
            const endObj = new Date(data.endDate);
            if (!Number.isNaN(endObj.getTime()) && curMs > endObj.getTime()) {
                const formatted = Modal.formatLaunchDateLabel(data.endDate);
                const msg = i18n.t('journey.missionEndedNotice', { date: formatted });
                return {
                    kind: 'ended',
                    text: msg && msg !== 'journey.missionEndedNotice'
                        ? msg
                        : `Mission ended on ${formatted} — not in space on the selected date.`
                };
            }
        }

        if ('launchDate' in data && data.launchDate) {
            const launchObj = new Date(data.launchDate);
            if (!Number.isNaN(launchObj.getTime()) && curMs < launchObj.getTime()) {
                const formatted = Modal.formatLaunchDateLabel(data.launchDate);
                const msg = i18n.t('journey.notYetLaunchedNotice', { date: formatted });
                return {
                    kind: 'prelaunch',
                    text: msg && msg !== 'journey.notYetLaunchedNotice'
                        ? msg
                        : `Not yet launched (${formatted}) — not in space on the selected date.`
                };
            }
        }

        return null;
    }

    private createMissionStatusBannerHtml(notice: { kind: 'ended' | 'prelaunch'; text: string }): string {
        return `<div class="mission-status-banner is-${notice.kind}">${escapeAttr(notice.text)}</div>`;
    }

    private getExtraInfo(data: ModalData | CustomModalData): string {
        const stats: { label: string; value: string; tooltipTitle: string; tooltipText: string; subValue?: string }[] = [];
        let additionalHtml = '';

        const createChip = (label: string, value: string, tooltipTitle: string, tooltipText: string, subValue?: string) => `
            <div class="stat-chip">
                <div class="stat-label-wrap">
                    <span class="stat-label">${label}</span>
                    <button type="button" class="info-btn gui-info-icon" aria-label="${escapeAttr(tooltipTitle)}" data-title="${escapeAttr(tooltipTitle)}" data-text="${escapeAttr(tooltipText)}">i</button>
                </div>
                <span class="stat-value">${value}</span>
                ${subValue ? `<span class="stat-subvalue">${subValue}</span>` : ''}
            </div>
        `;

        if ('targetBody' in data || 'escaping' in data || 'launchDate' in data) {
            stats.push({
                label: i18n.t('modal.labels.type'),
                value: i18n.t('modal.labels.spacecraftType'),
                tooltipTitle: i18n.t('modal.tooltipTitles.spacecraft'),
                tooltipText: i18n.t('modal.tooltips.spacecraft')
            });

            const statusNotice = this.getMissionStatusNotice(data);
            if (statusNotice) {
                additionalHtml += this.createMissionStatusBannerHtml(statusNotice);
            }

            if (this.shouldShowLaunchDateButton(data)) {
                additionalHtml += this.createLaunchDateButtonHtml((data as SpacecraftData).launchDate!);
            }
        }

        if ('ra' in data && data.ra !== undefined && 'dec' in data && data.dec !== undefined) {
            const raFormatted = typeof data.ra === 'number' ? i18n.formatNumber(data.ra, { maximumFractionDigits: 2 }) : data.ra;
            const decFormatted = typeof data.dec === 'number' ? i18n.formatNumber(data.dec, { maximumFractionDigits: 2 }) : data.dec;
            stats.push({
                label: i18n.t('modal.labels.rightAsc'),
                value: `${raFormatted}h`,
                tooltipTitle: i18n.t('modal.tooltipTitles.rightAsc'),
                tooltipText: i18n.t('modal.tooltips.rightAsc')
            });
            stats.push({
                label: i18n.t('modal.labels.declination'),
                value: `${decFormatted}°`,
                tooltipTitle: i18n.t('modal.tooltipTitles.declination'),
                tooltipText: i18n.t('modal.tooltips.declination')
            });
        }

        if ('semiMajorAxis' in data) {
            const comet = data as CometData;
            const displayRadius = comet.displayRadius !== undefined ? comet.displayRadius : comet.radius;
            const radiusInfo = this.formatRadius(displayRadius);
            const smaFormatted = typeof comet.semiMajorAxis === 'number'
                ? i18n.formatNumber(comet.semiMajorAxis, { maximumFractionDigits: 2 })
                : comet.semiMajorAxis;
            const eccFormatted = typeof comet.eccentricity === 'number'
                ? i18n.formatNumber(comet.eccentricity, { maximumFractionDigits: 4 })
                : comet.eccentricity;

            stats.push({
                label: i18n.t('modal.labels.radius'),
                value: radiusInfo.value,
                tooltipTitle: i18n.t('modal.tooltipTitles.radius'),
                tooltipText: i18n.t('modal.tooltips.cometRadius')
            });
            stats.push({ label: i18n.t('modal.labels.semiMajorAxis'), value: `${smaFormatted} AU`, tooltipTitle: i18n.t('modal.tooltipTitles.semiMajorAxis'), tooltipText: i18n.t('modal.tooltips.semiMajorAxis') });
            stats.push({ label: i18n.t('modal.labels.eccentricity'), value: `${eccFormatted}`, tooltipTitle: i18n.t('modal.tooltipTitles.eccentricity'), tooltipText: i18n.t('modal.tooltips.eccentricity') });
            stats.push({ label: i18n.t('modal.labels.period'), value: this.formatPeriodText(comet.period), tooltipTitle: i18n.t('modal.tooltipTitles.period'), tooltipText: i18n.t('modal.tooltips.cometPeriod') });
        } else if ('radius' in data) {
            const body = data as CelestialBodyData;
            const displayRadius = body.displayRadius !== undefined ? body.displayRadius : body.radius;

            let isMoon = false;
            for (const planet of SolarSystemData) {
                if (planet.moons && planet.moons.find(m => m.name === body.name)) {
                    isMoon = true;
                    break;
                }
            }

            const displayDistance = body.distanceAU ?? body.distance;
            const radiusInfo = this.formatRadius(displayRadius);
            const distFormatted = typeof displayDistance === 'number'
                ? i18n.formatNumber(displayDistance, { maximumFractionDigits: 3 })
                : displayDistance;

            const isEarth = body.name === 'Earth';
            if (!isEarth) {
                stats.push({
                    label: i18n.t('modal.labels.radius'),
                    value: radiusInfo.value,
                    subValue: radiusInfo.subValue,
                    tooltipTitle: i18n.t('modal.tooltipTitles.radius'),
                    tooltipText: i18n.t('modal.tooltips.radiusEarth')
                });
            }

            const isSun = body.name === 'Sun' || (body.distance === 0 && body.period === 0 && !isMoon);
            if (!isSun) {
                stats.push({ label: i18n.t('modal.labels.distance'), value: `${distFormatted} AU`, tooltipTitle: i18n.t('modal.tooltipTitles.distance'), tooltipText: isMoon ? i18n.t('modal.tooltips.distPlanet') : i18n.t('modal.tooltips.distSun') });
                stats.push({ label: i18n.t('modal.labels.period'), value: this.formatPeriodText(body.period), tooltipTitle: i18n.t('modal.tooltipTitles.period'), tooltipText: isMoon ? i18n.t('modal.tooltips.orbitPlanet') : i18n.t('modal.tooltips.orbitSun') });
            }

            if (body.axialTilt !== undefined) {
                const tiltFormatted = typeof body.axialTilt === 'number'
                    ? i18n.formatNumber(body.axialTilt, { maximumFractionDigits: 2 })
                    : body.axialTilt;
                stats.push({ label: i18n.t('modal.labels.axialTilt'), value: `${tiltFormatted}°`, tooltipTitle: i18n.t('modal.tooltipTitles.axialTilt'), tooltipText: i18n.t('modal.tooltips.axialTilt') });
            }
        } else if ('stars' in data && 'connections' in data) {
            const constellation = data as ConstellationData;
            if (constellation.stars && constellation.stars.length > 0) {
                stats.push({ label: i18n.t('modal.labels.stars'), value: `${i18n.formatNumber(constellation.stars.length)}`, tooltipTitle: i18n.t('modal.tooltipTitles.stars'), tooltipText: i18n.t('modal.tooltips.constellationStars') });
            }
            if (constellation.brightestStar) {
                stats.push({ label: i18n.t('modal.labels.brightest'), value: `${constellation.brightestStar}`, tooltipTitle: i18n.t('modal.tooltipTitles.brightest'), tooltipText: i18n.t('modal.tooltips.brightestStar') });
            }
            if (constellation.area) {
                const areaFormatted = typeof constellation.area === 'number' ? i18n.formatNumber(constellation.area) : constellation.area;
                stats.push({ label: i18n.t('modal.labels.area'), value: `${areaFormatted} sq°`, tooltipTitle: i18n.t('modal.tooltipTitles.area'), tooltipText: i18n.t('modal.tooltips.constellationArea') });
            }
            if (constellation.family) {
                const familyName = i18n.getConstellationFamily(constellation.name, constellation.family);
                stats.push({ label: i18n.t('modal.labels.family'), value: `${familyName}`, tooltipTitle: i18n.t('modal.tooltipTitles.family'), tooltipText: i18n.t('modal.tooltips.constellationFamily') });
            }
        }

        let gridHtml = '';
        if (stats.length > 0) {
            gridHtml = `<div class="telemetry-grid">${stats.map(s => createChip(s.label, s.value, s.tooltipTitle, s.tooltipText, s.subValue)).join('')}</div>`;
        }

        return gridHtml + additionalHtml;
    }

    private setupGalleryLogic(data: ModalData | CustomModalData) {
        if (data.images && data.images.length > 1) {
            let currentIndex = 0;
            const images = this.contentElement.querySelectorAll('.gallery-img') as NodeListOf<HTMLElement>;
            const prevBtn = this.contentElement.querySelector('.prev-btn') as HTMLElement;
            const nextBtn = this.contentElement.querySelector('.next-btn') as HTMLElement;

            const showImage = (index: number) => {
                images.forEach((img, i) => {
                    img.style.opacity = i === index ? '1' : '0';
                });
            };

            if (prevBtn) prevBtn.onclick = () => {
                currentIndex = (currentIndex - 1 + images.length) % images.length;
                showImage(currentIndex);
            };

            if (nextBtn) nextBtn.onclick = () => {
                currentIndex = (currentIndex + 1) % images.length;
                showImage(currentIndex);
            };
        }
    }

    private positionTooltip(btn: HTMLElement) {
        const title = btn.getAttribute('data-title') || '';
        const text = btn.getAttribute('data-text') || '';

        this.tooltipElement.innerHTML = '';
        const titleDiv = document.createElement('div');
        titleDiv.className = 'modal-tooltip-title';
        titleDiv.textContent = title;
        const textDiv = document.createElement('div');
        textDiv.className = 'modal-tooltip-text';
        textDiv.textContent = text;
        this.tooltipElement.appendChild(titleDiv);
        this.tooltipElement.appendChild(textDiv);
        this.tooltipElement.style.display = 'block';

        const rect = btn.getBoundingClientRect();

        let top = rect.top - this.tooltipElement.offsetHeight - 10;
        let left = rect.left - (this.tooltipElement.offsetWidth / 2) + (rect.width / 2);

        if (top < 0) {
            top = rect.bottom + 10;
        }

        if (left + this.tooltipElement.offsetWidth > window.innerWidth) {
            left = window.innerWidth - this.tooltipElement.offsetWidth - 10;
        }

        if (left < 0) {
            left = 10;
        }

        this.tooltipElement.style.top = `${top}px`;
        this.tooltipElement.style.left = `${left}px`;
    }

    private bindJumpToDateButton(btn: HTMLElement): void {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const dateStr = btn.getAttribute('data-date');
            if (dateStr) {
                EventBus.emit('jump-to-date', dateStr);
            }
        });
    }

    private setupJumpToDateButtons() {
        const jumpToDateButtons = this.contentElement.querySelectorAll('.jump-to-date-btn') as NodeListOf<HTMLElement>;
        jumpToDateButtons.forEach(btn => this.bindJumpToDateButton(btn));
    }

    /**
     * Dynamically shows or hides the spacecraft Launch Date button when the active simulation date
     * changes, without interrupting audio narration or resetting gallery state.
     */
    public syncSimDate(simDate?: Date | null): void {
        if (!this.isOpen || !this.currentData || !this.contentElement) return;
        if (!('launchDate' in this.currentData) || !this.currentData.launchDate) return;

        const shouldShow = this.shouldShowLaunchDateButton(this.currentData, simDate);
        const existingBtn = this.contentElement.querySelector<HTMLElement>('.jump-to-date-btn');
        const statusNotice = this.getMissionStatusNotice(this.currentData, simDate);
        const existingBanner = this.contentElement.querySelector<HTMLElement>('.mission-status-banner');

        if (!statusNotice && existingBanner) {
            existingBanner.remove();
        } else if (statusNotice) {
            const banner = existingBanner || document.createElement('div');
            banner.className = `mission-status-banner is-${statusNotice.kind}`;
            banner.textContent = statusNotice.text;
            if (!existingBanner) {
                const anchor = existingBtn || this.contentElement.querySelector('.modal-links-section');
                if (anchor) {
                    this.contentElement.insertBefore(banner, anchor);
                } else {
                    this.contentElement.appendChild(banner);
                }
            }
        }

        if (!shouldShow && existingBtn) {
            existingBtn.remove();
        } else if (shouldShow && !existingBtn) {
            const launchDate = this.currentData.launchDate;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'jump-to-date-btn';
            btn.setAttribute('data-date', launchDate);
            btn.textContent = i18n.t('ui.jumpToDate', { date: Modal.formatLaunchDateLabel(launchDate) });
            this.bindJumpToDateButton(btn);

            const linksSection = this.contentElement.querySelector('.modal-links-section');
            if (linksSection) {
                this.contentElement.insertBefore(btn, linksSection);
            } else {
                this.contentElement.appendChild(btn);
            }
        }
    }

    private setupInfoButtons() {
        const infoButtons = this.contentElement.querySelectorAll('.info-btn') as NodeListOf<HTMLElement>;

        infoButtons.forEach(btn => {
            let isTouch = false;

            btn.addEventListener('touchstart', () => {
                isTouch = true;
            }, { passive: true });

            btn.addEventListener('mouseenter', () => {
                if (!isTouch) {
                    this.positionTooltip(btn);
                }
            });

            btn.addEventListener('mouseleave', () => {
                if (!isTouch) {
                    this.tooltipElement.style.display = 'none';
                }
            });

            btn.addEventListener('focus', () => {
                if (!isTouch) {
                    this.positionTooltip(btn);
                }
            });

            btn.addEventListener('blur', () => {
                if (!isTouch) {
                    this.tooltipElement.style.display = 'none';
                }
            });

            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (isTouch) {
                    const title = btn.getAttribute('data-title') || '';
                    const currentTitle = this.tooltipElement.querySelector('.modal-tooltip-title')?.textContent || '';
                    const isCurrentlyShowing = this.tooltipElement.style.display === 'block' && currentTitle === title;

                    if (isCurrentlyShowing) {
                        this.tooltipElement.style.display = 'none';
                    } else {
                        this.positionTooltip(btn);
                    }
                } else {
                    this.positionTooltip(btn);
                }
            });
        });
    }

    public isShowingPopup(key?: string): boolean {
        if (!this.isOpen || !this.currentData) return false;
        const custom = this.currentData as CustomModalData;
        if (key) {
            return custom.titleKey === key;
        }
        return !!custom.titleKey;
    }

    public show(data: ModalData | CustomModalData, preserveAudio: boolean = false) {
        if (!this.contentElement) return;

        if (!this.isOpen && typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
            this.previousFocusedElement = document.activeElement;
        }

        this.isOpen = true;
        this.currentData = data;

        let displayName = data.name;
        let displayDesc = data.description;

        const custom = data as CustomModalData;
        if (custom.titleKey) {
            displayName = i18n.t(custom.titleKey);
            displayDesc = custom.descKey ? i18n.t(custom.descKey) : data.description;
        } else {
            const popup = i18n.resolvePopup?.(data.name);
            if (popup) {
                custom.titleKey = popup.titleKey;
                custom.descKey = popup.descKey;
                displayName = i18n.t(popup.titleKey);
                displayDesc = i18n.t(popup.descKey);
            } else if ('targetBody' in data || 'escaping' in data || 'launchDate' in data) {
                displayName = i18n.getSpacecraftName(data.name);
                displayDesc = i18n.getSpacecraftDescription(data.name, data.description);
            } else if ('semiMajorAxis' in data) {
                displayName = i18n.getCometName(data.name);
                displayDesc = i18n.getCometDescription(data.name, data.description);
            } else if ('stars' in data && 'connections' in data) {
                displayName = i18n.getConstellationName(data.name);
                displayDesc = i18n.getConstellationDescription(data.name, data.description);
            } else if ('ra' in data && 'dec' in data) {
                displayName = i18n.getStarName(data.name);
                displayDesc = i18n.getStarDescription(data.name, data.description);
            } else {
                displayName = i18n.getBodyName(data.name);
                displayDesc = i18n.getBodyDescription(data.name, data.description);
            }
        }

        if (this.titleElement) {
            if (custom.titleIcon) {
                this.titleElement.innerHTML = `${svgIcon(custom.titleIcon, 'obs-svg-icon modal-title-icon')}<span></span>`;
                const span = this.titleElement.querySelector('span');
                if (span) span.textContent = displayName;
            } else {
                this.titleElement.textContent = displayName;
            }
        }

        const galleryHtml = this.getGalleryHtml(data);
        const linksHtml = this.getLinksHtml(data);
        const extraInfo = this.getExtraInfo(data);

        this.contentElement.innerHTML = `
            ${galleryHtml}
            <p class="description">${displayDesc || i18n.t('modal.noDescription')}</p>
            ${extraInfo}
            ${linksHtml}
        `;

        this.setupGalleryLogic(data);
        this.setupInfoButtons();
        this.setupJumpToDateButtons();
        const hideAudio = !this.enableAudioGuide || Boolean(custom.hideAudioGuide);
        if (this.audioGuideBtn) {
            this.audioGuideBtn.style.display = hideAudio ? 'none' : '';
            this.audioGuideBtn.hidden = hideAudio;
        }
        if (hideAudio) {
            this._audioNarrator?.stop();
            this.updateAudioGuideButtonLabel(false);
        } else if (!preserveAudio) {
            this._audioNarrator?.stop();
            this.updateAudioGuideButtonLabel(false);
        } else {
            this.updateAudioGuideButtonLabel(this._audioNarrator ? this._audioNarrator.isSpeaking() : false);
        }
        this.modalElement.style.display = 'block';
        custom.onAfterShow?.(this);
    }

    public hide() {
        const wasOpen = this.isOpen;
        this.isOpen = false;
        this.currentData = null;
        if (this.titleElement) {
            this.titleElement.textContent = '';
        }
        this._audioNarrator?.stop();
        this.updateAudioGuideButtonLabel(false);
        this.modalElement.style.display = 'none';
        this.tooltipElement.style.display = 'none';

        if (wasOpen) {
            this.onHideCallback?.();
        }

        if (wasOpen && this.previousFocusedElement && this.previousFocusedElement.isConnected) {
            try {
                this.previousFocusedElement.focus({ preventScroll: true });
            } catch {
                // Ignore focus restoration errors in non-DOM test environments
            }
        }
        this.previousFocusedElement = null;
    }

    private updateAudioGuideButtonLabel(isSpeaking: boolean): void {
        if (!this.audioGuideBtn) return;
        const listenLabel = i18n.t('modal.audioGuide') || 'Listen';
        const playingLabel = i18n.t('modal.audioPlaying') || 'Playing...';
        const guideTitle = isSpeaking
            ? (i18n.t('modal.audioGuideStop') || 'Stop Narration')
            : (i18n.t('modal.audioGuideTitle') || 'Audio Guide Narration');
        const guideAria = isSpeaking
            ? (i18n.t('modal.audioGuidePlayingAria') || 'Stop celestial audio guide narration')
            : (i18n.t('modal.audioGuideAria') || 'Listen to celestial audio guide');

        this.audioGuideBtn.classList.toggle('speaking', isSpeaking);
        this.audioGuideBtn.title = guideTitle;
        this.audioGuideBtn.setAttribute('aria-label', guideAria);
        this.audioGuideBtn.innerHTML = isSpeaking
            ? `${svgIcon('audio-on')} <span class="audio-guide-label">${playingLabel}</span>`
            : `${svgIcon('headphones')} <span class="audio-guide-label">${listenLabel}</span>`;
    }

    public dispose() {
        this.hide();
        this._audioNarrator?.dispose();
        if (this.unregisterI18n) {
            this.unregisterI18n();
            this.unregisterI18n = null;
        }
        document.removeEventListener('click', this.hideTooltipHandler);
        document.removeEventListener('touchstart', this.hideTooltipHandler);
        if (this.modalElement.parentElement) {
            this.modalElement.parentElement.removeChild(this.modalElement);
        }
        if (this.tooltipElement.parentElement) {
            this.tooltipElement.parentElement.removeChild(this.tooltipElement);
        }
    }
}
