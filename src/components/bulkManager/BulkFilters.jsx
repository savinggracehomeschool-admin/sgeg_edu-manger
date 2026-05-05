import React from 'react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Search } from 'lucide-react';

export default function BulkFilters({
  search, onSearchChange,
  curriculumFilter, onCurriculumChange, curriculums,
  phaseFilter, onPhaseChange, phases,
  teacherFilter, onTeacherChange, teachers,
  subAccountFilter, onSubAccountChange, subAccounts,
}) {
  return (
    <div className="flex flex-wrap gap-3 items-center">
      <div className="relative flex-1 min-w-[200px] max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          placeholder="Search courses..."
          value={search}
          onChange={e => onSearchChange(e.target.value)}
          className="pl-9"
        />
      </div>
      <Select value={curriculumFilter} onValueChange={onCurriculumChange}>
        <SelectTrigger className="w-[180px]">
          <SelectValue placeholder="All Curricula" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All Curricula</SelectItem>
          {curriculums.map(c => (
            <SelectItem key={c} value={c}>{c}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={phaseFilter} onValueChange={onPhaseChange}>
        <SelectTrigger className="w-[200px]">
          <SelectValue placeholder="All Phases" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All Phases</SelectItem>
          {phases.map(p => (
            <SelectItem key={p} value={p}>{p}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={teacherFilter} onValueChange={onTeacherChange}>
        <SelectTrigger className="w-[200px]">
          <SelectValue placeholder="All Teachers" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All Teachers</SelectItem>
          {teachers.map(t => (
            <SelectItem key={t.user_id} value={t.user_id}>{t.user_name || t.user_email}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={subAccountFilter} onValueChange={onSubAccountChange}>
        <SelectTrigger className="w-[220px]">
          <SelectValue placeholder="All Sub-Accounts" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All Sub-Accounts</SelectItem>
          {subAccounts.map(sa => (
            <SelectItem key={sa.account_id} value={sa.account_id}>{sa.name}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}